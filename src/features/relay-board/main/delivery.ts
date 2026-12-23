import type { Delivery, MergeRequest } from '../shared/api'

export function validMrUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/gitcode\.com\/[\w-][\w.-]*\/[\w-][\w.-]*\/merge_requests\/[1-9]\d*$/.test(url) &&
    url !== 'https://gitcode.com/slowice/MatrixAssistant_5106/merge_requests/2'
}

function parseMr(value: unknown): MergeRequest {
  if (!value || typeof value !== 'object' || !('url' in value) || !validMrUrl(value.url)) {
    throw new Error('MR 地址无效')
  }
  const checkedAt = 'checkedAt' in value && typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt))
    ? value.checkedAt : ''
  const mergedAt = 'mergedAt' in value && typeof value.mergedAt === 'string' && Number.isFinite(Date.parse(value.mergedAt))
    ? value.mergedAt : ''
  const state = 'state' in value && checkedAt ? value.state : 'unknown'
  return {
    url: value.url, checkedAt, mergedAt,
    state: state === 'merged' && mergedAt ? 'merged' : state === 'closed' || state === 'open' ? state : 'unknown'
  }
}

export function delivery(data: Record<string, unknown>, confirmed: boolean): Delivery {
  const empty: Delivery = { stage: confirmed ? '待检视' : '协作中', mrs: [], pending: false }
  if (!data.id) return empty
  if (data.version !== 1 || !Array.isArray(data.mrs) || typeof data.pending !== 'boolean' || typeof data.noMr !== 'boolean') {
    throw new Error('MR 记录格式异常')
  }
  const mrs = data.mrs.map(parseMr)
  if (!mrs.length && data.noMr) return { ...empty, stage: '无需合入' }
  if (!mrs.length || data.noMr || new Set(mrs.map(m => m.url)).size !== mrs.length) throw new Error('MR 记录冲突')
  const merged = !data.pending && mrs.every(m => m.state === 'merged')
  return { stage: merged ? '已完成' : '待合入', mrs, pending: data.pending }
}
