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

export type Delivery = {
  stage: '协作中' | '待检视' | '待合入' | '已完成' | '无需合入'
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

export type BoardItem = Requirement & Delivery
export type Snapshot = { items: BoardItem[]; errors: string[] }
export type RelayBoardApi = { relayBoard: { snapshot(): Promise<Snapshot>; openMr(url: string): Promise<void> } }
