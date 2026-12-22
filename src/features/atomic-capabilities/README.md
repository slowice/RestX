# 原子能力

开发新功能前，先在「原子能力」按任务关键词搜索，也可以直接查看 [注册表](shared/index.ts)。搜索会同时匹配名称、描述、标签和 ID。用空格分隔的条件需要全部命中。找到候选项后，用合成输入试运行，确认结果符合预期再复用。

每项能力都要单独确认测试所需的资源、用途和权限。用 resources 声明字段，页面会在操作参数上方展示它们。无外部依赖时显式声明空数组。只读字段由运行环境解析。默认值从本机 ~/.restx/config/atomic-resources.json 中按能力 ID 读取，切换能力后恢复默认值。不要写入凭据。示例配置如下。

```json
{
  "gitcode.mr": { "repository": "owner/repo", "head": "test/mr", "base": "main" },
  "github.commit": { "repository": "/absolute/path/to/local/test-repository" }
}
```

GitCode 复用代码自检设置中的令牌。创建 MR 使用资源区的源分支和目标分支，其他操作按 MR 编号或评论 ID 定位。GitHub 预览支持公开提交，合入需要干净的本地分支。预览有效期十分钟，确认后执行 cherry-pick -x，不推送。冲突时在目标仓库中用 git status 检查，解决后继续或取消。

每个写操作都要在主进程校验输入并明确确认。标签建议包含使用者可能搜索的同义词。示例会展示在页面和调用代码中，请使用合成数据。涉及系统权限的操作需要单独设计所属特性的 main 和 preload 接口。

## 注册一项能力

下面的示例仅用于说明接入方式。先在 `shared/trim.ts` 定义能力。

```ts
import { defineCapability } from './define'

export const trim = defineCapability({
  name: '去除首尾空白',
  description: '清理字符串两端的空格和换行，保留中间的空格。',
  tags: ['文本', '清洗', 'trim'],
  resources: [],
  example: '  RestX  ',
  parse(value: unknown) {
    if (typeof value !== 'string') throw new Error('请输入字符串')
    return value
  },
  execute(value) {
    return value.trim()
  }
})
```

在 `shared/index.ts` 导入该定义，将 `'text.trim': trim` 加入已有的 `atomicCapabilities` 对象。ID 是调用方使用的稳定键。页面会自动生成试运行表单和调用示例。同步或异步的 execute 都可以使用，run 会先执行 parse。

## 在其他特性中复用

在消费方的 renderer 特性声明中将 `'atomic-capabilities.renderer'` 加入 requires。以下路径适用于 `src/features/<消费方>/renderer/` 下的文件。

```ts
import { atomicCapabilities } from '../../atomic-capabilities/shared'

const result = await atomicCapabilities['text.trim'].run('  RestX  ')
```

调用方负责处理错误和业务状态。不要直接导入能力的实现文件。
