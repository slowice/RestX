export const matrixNames = {
  'matrix.start': 'Matrix 项目启动',
  'matrix.hello': '你好验证',
  'matrix.sdd': '简单 SDD 执行'
} as const

export type MatrixId = keyof typeof matrixNames
export function isMatrixId(value: unknown): value is MatrixId {
  return typeof value === 'string' && Object.hasOwn(matrixNames, value)
}

export type MatrixInput = { mode?: 'launch' | 'reuse'; timeoutSeconds?: number }
export type MatrixResult = {
  status: '通过' | '失败' | '已取消'
  message: string
  directory: string
  report: string
}

export function parseMatrix(id: MatrixId, value: unknown): MatrixInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请输入运行参数。')
  const input = value as Record<string, unknown>
  if (Object.keys(input).some(key => !['mode', 'timeoutSeconds'].includes(key))) {
    throw new Error('只能指定运行模式和超时秒数。')
  }
  const mode = input.mode ?? 'launch'
  if (mode !== 'launch' && mode !== 'reuse') throw new Error('请选择启动或复用客户端。')
  if (id === 'matrix.start') {
    if (mode !== 'launch' || input.timeoutSeconds !== undefined) throw new Error('启动使用固定的登录与会话等待时间。')
    return { mode }
  }
  const timeoutSeconds = input.timeoutSeconds ?? (id === 'matrix.hello' ? 120 : 300)
  if (typeof timeoutSeconds !== 'number' || !Number.isSafeInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 3600) {
    throw new Error('等待时间必须为 1 到 3600 秒的整数。')
  }
  return { mode, timeoutSeconds }
}
