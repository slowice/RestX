import { matrixNames, parseMatrix, type MatrixId, type MatrixInput, type MatrixResult } from './matrix'
import type { AtomicCapability } from './define'
import { defineCapability } from './define'
import type { AtomicCapabilitiesApi, GitCodeInput } from './api'
import { parseGitCode, parseGitHub } from './inputs'

declare const window: { restx: AtomicCapabilitiesApi }

const repository = 'owner/repo'
export const mrExamples: { label: string; input: GitCodeInput }[] = [
  { label: '读取讨论和行内评论', input: { action: 'comments', repository, number: 1, page: 1 } },
  { label: '创建 MR', input: { action: 'create', repository, head: 'feature', base: 'main', title: '变更标题', body: '变更说明' } },
  { label: '修改 MR', input: { action: 'update', repository, number: 1, title: '新标题' } },
  { label: '新增普通评论', input: { action: 'comment', repository, number: 1, body: '评论内容' } },
  { label: '编辑已有评论', input: { action: 'editComment', repository, commentId: 1, body: '修订后的评论' } }
]

function matrixCapability(id: MatrixId, description: string, tags: string[]) {
  const fields = [
    { key: 'project', label: '测试脚本仓库' },
    { key: 'exe', label: 'Matrix 客户端' },
    { key: 'app', label: '应用目录' },
    { key: 'employees', label: '数字员工' },
    ...(id === 'matrix.sdd' ? [{ key: 'workflow', label: '工作流' }] : []),
    { key: 'login', label: '登录方式' },
    { key: 'reports', label: '本机报告目录' },
    { key: 'config', label: '资源配置文件' }
  ]
  return defineCapability<MatrixInput, MatrixResult>({
    name: matrixNames[id],
    description,
    tags: ['Matrix', '格物', '黄蓝测试', ...tags],
    resources: fields.map(field => ({ ...field, readOnly: true })),
    example: id === 'matrix.start' ? {} : { mode: 'launch', timeoutSeconds: id === 'matrix.hello' ? 120 : 300 },
    parse: value => parseMatrix(id, value),
    execute: input => window.restx.atomic.matrix(id, input)
  })
}

export const atomicCapabilities = {
  'gitcode.mr': defineCapability({
    name: 'GitCode 合并请求',
    description: '使用设置中的 GitCode 令牌。number 为 MR 编号，commentId 为仓库内的评论 ID。每页读取 100 条，写入前需确认。',
    tags: ['MR', '创建', '修改', '读取评论', '编辑评论', '行内讨论'],
    resources: [
      { key: 'repository', label: 'GitCode 仓库', placeholder: 'owner/repo' },
      { key: 'head', label: '源分支', placeholder: 'feature 或 owner:feature' },
      { key: 'base', label: '目标分支', placeholder: 'main' }
    ],
    example: mrExamples[0].input,
    parse: parseGitCode,
    execute: input => window.restx.atomic.gitCode(input)
  }),
  'github.commit': defineCapability({
    name: 'GitHub 提交合入',
    description: '粘贴公开提交链接查看差异。选择本地仓库后，可确认将单个提交合入当前分支。不会推送远端。',
    tags: ['commit', '链接', '差异', '合并', 'cherry-pick'],
    resources: [
      { key: 'source', label: 'GitHub 来源仓库', readOnly: true },
      { key: 'sha', label: '来源提交', readOnly: true },
      { key: 'repository', label: '本地目标仓库', optional: true, placeholder: '留空仅查看差异' },
      { key: 'branch', label: '当前分支', readOnly: true }
    ],
    example: { url: 'https://github.com/octocat/Hello-World/commit/553c2077f0edc3d5dc5d17262f6aa498e69d6f8e', repository: '' },
    parse: parseGitHub,
    execute: input => window.restx.atomic.preview(input)
  }),
  'matrix.start': matrixCapability('matrix.start', '启动客户端，等待登录并新建豆包会话。确认员工归属和输入框可用后保留窗口。', ['启动', '登录', '新建会话']),
  'matrix.hello': matrixCapability('matrix.hello', '分别向两位数字员工发送一次「你好」，确认同一会话内收到非空的最终回复。', ['问候', '对话', '回复']),
  'matrix.sdd': matrixCapability('matrix.sdd', '运行三阶段问候卡工作流。每位员工各回答三题，依次核对需求、设计和验收产物。', ['SDD', '工作流', '问候卡'])
} satisfies Record<string, AtomicCapability>

export function cherryPick(previewId: string) {
  return window.restx.atomic.cherryPick(previewId)
}
