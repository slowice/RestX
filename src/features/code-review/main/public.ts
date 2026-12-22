import { gitCodeSettings } from './services/gitcode-settings'
import { GITCODE_API_BASE_URL } from './services/gitcode-adapter'

// Only main-process consumers of code-review.main may use the configured GitCode account.
export async function requestGitCodePull(path: string, method: 'GET' | 'POST' | 'PATCH', body?: object) {
  if (!/^\/repos\/[\w-][\w.-]*\/[\w-][\w.-]*\/pulls(?:\/\d+|\/comments\/\d+|\/\d+\/comments(?:\?page=\d+&per_page=100)?)?$/.test(path)) {
    throw new Error('GitCode 请求路径无效。')
  }
  const token = gitCodeSettings.getSecret()
  if (!token) throw new Error('请先在设置中配置 GitCode 个人访问令牌（PAT）。')
  const response = await fetch(GITCODE_API_BASE_URL + path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(30000)
  }).catch(() => { throw new Error('GitCode 请求未收到响应。请先核对远端状态再重试。') })
  if (response.status === 401 || response.status === 403) throw new Error('请检查 GitCode 令牌及仓库操作权限。')
  if (!response.ok) throw new Error(`GitCode 请求失败（HTTP ${response.status}），请核对目标和参数。`)
  return response
}
