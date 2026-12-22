import type { GitCodeInput, GitHubInput } from './api'

function fields(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请输入 JSON 对象。')
  const data = value as Record<string, unknown>
  function text(key: string, allowEmpty = false) {
    const v = data[key]
    if (typeof v !== 'string' || (!allowEmpty && !v.trim()) || v.length > 65536 || v.includes('\0')) {
      throw new Error(`请检查 ${key} 字段。`)
    }
    return v
  }
  function positive(key: string) {
    const v = data[key]
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1) throw new Error(`${key} 必须是正整数。`)
    return v
  }
  return { data, text, positive }
}

export function parseGitCode(value: unknown): GitCodeInput {
  const { data, text, positive } = fields(value)
  const repository = text('repository').trim()
  if (!/^[\w-][\w.-]*\/[\w-][\w.-]*$/.test(repository) || repository.length > 256) {
    throw new Error('仓库格式应为 owner/repo。')
  }
  const action = text('action')
  switch (action) {
    case 'create':
      return { action, repository, head: text('head'), base: text('base'), title: text('title'),
        body: data.body === undefined ? undefined : text('body', true) }
    case 'update':
      if (data.title === undefined && data.body === undefined) throw new Error('请指定要修改的 title 或 body。')
      return { action, repository, number: positive('number'),
        title: data.title === undefined ? undefined : text('title'),
        body: data.body === undefined ? undefined : text('body', true) }
    case 'comments':
      return { action, repository, number: positive('number'), page: data.page === undefined ? 1 : positive('page') }
    case 'comment':
      return { action, repository, number: positive('number'), body: text('body') }
    case 'editComment':
      return { action, repository, commentId: positive('commentId'), body: text('body') }
    default:
      throw new Error('未知 GitCode 操作，请选择操作示例。')
  }
}

export const commitLink = /^https:\/\/github\.com\/([\w-]+)\/([\w-][\w.-]*)\/commit\/([0-9a-f]{7,40})\/?(?:[?#][^\s]*)?$/i

export function parseGitHub(value: unknown): GitHubInput {
  const { data, text } = fields(value)
  const url = text('url').trim()
  if (!commitLink.test(url)) throw new Error('请输入 https://github.com/owner/repo/commit/提交哈希 链接。')
  return { url, repository: data.repository === undefined ? '' : text('repository', true).trim() }
}
