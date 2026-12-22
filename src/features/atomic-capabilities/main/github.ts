import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import { promisify } from 'node:util'
import { dialog } from 'electron'
import type { CommitPreview, GitHubInput } from '../shared/api'
import { commitLink } from '../shared/inputs'

const execute = promisify(execFile)
const pending = new Map<number, {
  target: NonNullable<CommitPreview['target']>
  remote: string
  sha: string
  expires: number
}>()
let applying = false

async function git(cwd: string, ...args: string[]) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' }
  // The selected directory must determine the worktree and index.
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY']) {
    Reflect.deleteProperty(env, key)
  }
  const { stdout } = await execute('git', args, {
    cwd, env, windowsHide: true, timeout: 120000, maxBuffer: 4 * 1024 * 1024
  })
  return stdout.trim()
}

export async function localRepository(path: unknown) {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0') || path.length > 32768) {
    throw new Error('请选择本地仓库根目录。')
  }
  const [top, branch, head, remoteUrl, refs] = await Promise.all([
    git(path, 'rev-parse', '--show-toplevel'),
    git(path, 'symbolic-ref', '--short', 'HEAD').catch(() => ''),
    git(path, 'rev-parse', '--verify', 'HEAD'),
    git(path, 'remote', 'get-url', 'origin').catch(() => ''),
    git(path, 'for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin')
  ]).catch(() => { throw new Error('无法读取仓库，请选择有提交的 Git 仓库根目录。') })
  if (await realpath(path) !== await realpath(top)) throw new Error('请选择 Git 仓库根目录。')
  // Return only the slug. Remote URLs may contain credentials.
  const match = /^(?:https?:\/\/(?:[^/@]+@)?|ssh:\/\/(?:git@)?|git@)gitcode\.com[/:]([\w-][\w.-]*\/[\w-][\w.-]*?)(?:\.git)?\/?$/i.exec(remoteUrl)
  const branches = [...new Set(refs.split(/\r?\n/).filter(ref => ref && ref !== 'origin' && ref !== 'origin/HEAD')
    .map(ref => ref.replace(/^origin\//, '')))]
  return { branch, head, remote: match?.[1] ?? '', branches }
}

async function inspect(repository: string) {
  if (!isAbsolute(repository)) throw new Error('请选择本地 Git 仓库根目录。')
  const state = await Promise.all([
    realpath(repository),
    git(repository, 'rev-parse', '--show-toplevel'),
    git(repository, 'symbolic-ref', '--short', 'HEAD'),
    git(repository, 'rev-parse', '--verify', 'HEAD'),
    git(repository, 'rev-parse', '--absolute-git-dir'),
    git(repository, '--no-optional-locks', 'status', '--porcelain', '--untracked-files=normal', '--ignore-submodules=none')
  ]).catch(() => { throw new Error('请确认 Git 已安装，并选择有提交且已切换到本地分支的仓库。') })
  const [root, top, branch, head, dir, dirty] = state
  if (root !== await realpath(top)) throw new Error('请选择 Git 仓库根目录。')
  if (dirty) throw new Error('工作区、暂存区或未跟踪文件有变动，请先清理或保存。')
  const markers = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer', 'BISECT_START']
  if (markers.some(name => existsSync(resolve(dir, name)))) throw new Error('请先结束仓库中正在进行的 Git 操作。')
  return { repository: root, branch, head }
}

async function github(path: string, format: 'json' | 'diff') {
  const response = await fetch('https://api.github.com/repos/' + path, {
    headers: { Accept: format === 'json' ? 'application/vnd.github+json' : 'application/vnd.github.diff', 'User-Agent': 'RestX' },
    redirect: 'error', signal: AbortSignal.timeout(30000)
  }).catch(() => { throw new Error('无法连接 GitHub，请检查网络。') })
  if (!response.ok) throw new Error(`GitHub 请求失败（HTTP ${response.status}），请检查公开提交链接和访问限额。`)
  return response
}

export async function previewCommit(sender: number, input: GitHubInput): Promise<CommitPreview> {
  pending.delete(sender)
  const [, owner, repo, ref] = commitLink.exec(input.url)!
  const state = input.repository ? await inspect(input.repository) : null
  const path = `${owner}/${repo}/commits/`
  const { sha, commit, parents } = await (await github(path + ref, 'json')).json()
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha) || !sha.startsWith(ref.toLowerCase())
    || typeof commit?.message !== 'string' || !Array.isArray(parents)) throw new Error('GitHub 返回的提交信息无效。')
  if (state && parents.length > 1) throw new Error('合并提交需要指定主线。请清空本地仓库路径，仅预览。')
  const diff = await (await github(path + sha, 'diff')).text()
  if (!diff.trim() || !diff.startsWith('diff --git ')) throw new Error('未取得可预览的提交差异。')
  const target = state ? { ...state, previewId: randomUUID() } : null
  if (target) pending.set(sender, { target, sha, remote: `https://github.com/${owner}/${repo}.git`, expires: Date.now() + 600000 })
  return { sha, message: commit.message, author: commit.author?.name ?? '', diff, target }
}

export async function cherryPick(sender: number, id: unknown) {
  const preview = pending.get(sender)
  if (!preview || typeof id !== 'string' || preview.target.previewId !== id || preview.expires < Date.now()) {
    throw new Error('预览已失效，请重新预览。')
  }
  if (applying) throw new Error('已有提交正在合入。')
  applying = true
  pending.delete(sender)
  const { remote, sha, target: { repository, branch, head } } = preview
  async function verify() {
    const current = await inspect(repository)
    if (current.branch !== branch || current.head !== head || current.repository !== repository) {
      throw new Error('预览后目标仓库或分支已变化，请重新预览。')
    }
  }
  try {
    await verify()
    const { response } = await dialog.showMessageBox({
      type: 'warning', buttons: ['取消', '创建本地提交'], defaultId: 0, cancelId: 0,
      message: `确认 cherry-pick 到 ${branch}？`,
      detail: [repository, head, remote, sha, '只在当前分支创建提交。发生冲突时保留现场供手动处理。'].join('\n')
    })
    if (response !== 1) return null
    await verify()
    await git(repository, 'fetch', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', remote, sha)
      .catch(() => { throw new Error('无法获取该提交，请检查 Git 网络连接及仓库访问权限。') })
    await verify()
    try {
      await git(repository, 'cherry-pick', '-x', sha)
    } catch {
      const dir = await git(repository, 'rev-parse', '--absolute-git-dir')
      if (existsSync(resolve(dir, 'CHERRY_PICK_HEAD'))) {
        throw new Error('合入因冲突或空提交暂停。请用 git status 查看，解决后执行 git cherry-pick --continue，或用 git cherry-pick --abort 取消。')
      }
      throw new Error('cherry-pick 未成功，请检查 git status、本地提交身份和钩子。')
    }
    return { branch, commit: await git(repository, 'rev-parse', 'HEAD') }
  } finally {
    applying = false
  }
}
