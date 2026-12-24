export const threadChannel = 'feature:relay-board:open-thread'
export type LocalThread = { id: string; title: string }
export const boardChannel = 'feature:relay-board:snapshot'
export const openMrChannel = 'feature:relay-board:open-mr'

export type Message = {
  seq: number
  round: string
  sender: '蓝区' | '黄区'
  kind: string
  body: string
}

export type MergeRequest = {
  url: string
  state: 'merged' | 'closed' | 'open' | 'unknown'
  mergedAt: string
  checkedAt: string
}

export const stageChannel = 'feature:relay-board:set-stage'
export const stages = ['协作中', '待检视', '待合入', '已完成', '无需合入'] as const
export type Stage = typeof stages[number]

export type Delivery = {
  stage: Stage
  mrs: MergeRequest[]
  pending: boolean
}

export type Requirement = {
  id: string
  name: string
  repository: string
  owner: '待人工' | '蓝区' | '黄区' | '待确认' | '无'
  handoffConfirmed: boolean
  step: string
  inferred: boolean
  action: string
  reply: string
  updated: number
  messages: Message[]
  warning: string
}

export type BoardItem = Requirement & Delivery & { threads: LocalThread[]; automaticStage: Stage; manual: boolean }
export type Snapshot = { items: BoardItem[]; errors: string[] }
export type RelayBoardApi = {
  relayBoard: {
    snapshot(): Promise<Snapshot>
    setStage(id: string, stage: Stage | null): Promise<void>
    openThread(id: string, thread: string): Promise<void>
    openMr(url: string): Promise<void>
  }
}
