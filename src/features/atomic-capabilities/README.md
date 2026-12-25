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

## Matrix 测试资源

三个入口复用 MatrixAssistant 测试仓库里的脚本，无需将脚本、登录信息或客户端打进 RestX。

| 能力 | 单独执行 | 复用已启动客户端 |
| --- | --- | --- |
| matrix.start | start-client-session.cjs，登录并确认豆包空会话 | 不适用 |
| matrix.hello | run-client-tests.cjs --scenario hello | test-client-conversations.cjs |
| matrix.sdd | run-client-tests.cjs --scenario sdd | test-client-sdd.cjs |

按当前机器修改 ~/.restx/config/atomic-resources.json，保留已有能力配置。示例为已构建的 Electron 开发版。安装版将 exe 指向客户端可执行文件并去掉 app。project 是含 scripts 的根目录。Node.js 可从 PATH 解析，或用 node 字段指定绝对路径。Playwright 可来自脚本仓、应用目录或 modules 指定的 node_modules。

```json
{
  "matrix.start": {
    "project": "C:/workspace/MatrixAssistant",
    "exe": "C:/workspace/MatrixAssistant/node_modules/electron/dist/electron.exe",
    "app": "C:/workspace/MatrixAssistant",
    "profile": "C:/test/matrix-profile"
  }
}
```

matrix.hello 和 matrix.sdd 默认继承 matrix.start，也可按同名字段单独覆盖。只配置可信客户端和脚本。profile 是可选的 Electron 用户目录，不隔离工作流和服务端账号。默认等待本人登录。需要原脚本的登录能力时，credentials 只填写受保护的本机凭据文件路径，不在配置或页面填写密码。

启动后执行会通过组合入口复用第一位员工的空会话。若要连续执行两个场景，先运行 matrix.start，再分别选择复用。只有本次 RestX 进程通过 matrix.start 记录的客户端可复用。独立尝试前请退出占用相同配置的客户端。

「你好」默认每人等待 120 秒。SDD 默认每阶段等待 300 秒，按原脚本安装三阶段问候卡工作流，使用客户端已配置的工作区。报告和日志按运行目录保留在 ~/.restx/logs/atomic-capabilities 下，SDD 还会在报告旁保留两位员工的产物。切换页面不会终止已确认的脚本。
