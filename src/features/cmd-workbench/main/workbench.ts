import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { lstat, stat } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import type { ChangedFile, CmdWorktree } from '../shared/api'

const execute = promisify(execFile)
const win = process.platform === 'win32'
const git = (win && [process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]
  .filter((root): root is string => Boolean(root))
  .map(root => path.join(root, 'Git', 'cmd', 'git.exe')).find(existsSync)) || 'git'

async function requireDirectory(value: unknown): Promise<string> {
  if (typeof value !== 'string' || !path.isAbsolute(value) || /[\0\r\n]/.test(value)
    || (win && !/^(?:[a-z]:[\\/]|[\\/]{2}[^?.\\/])/i.test(value))) {
    throw new Error('请输入完整的文件夹路径。')
  }
  const directory = path.normalize(value)
  if (!(await stat(directory).catch(() => null))?.isDirectory()) {
    throw new Error('目录不存在或无法访问，请重新选择。')
  }
  return directory
}

async function runGit(directory: string, args: string[], noIndex = false): Promise<string> {
  try {
    const result = await execute(git, ['--no-optional-locks', '--literal-pathspecs', '-c', 'core.fsmonitor=false',
      '-C', directory, ...args], { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 2 * 1024 * 1024 })
    return result.stdout
  } catch (cause) {
    const error = cause as { code?: string | number; stdout?: string; stderr?: string }
    if (noIndex && error.code === 1 && typeof error.stdout === 'string') return error.stdout
    if (error.code === 'ENOENT') throw new Error('找不到 Git，请安装 Git 并重新打开 RestX。')
    if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new Error('Git 输出过大，请在 CMD 中查看。')
    if (error.stderr?.includes('not a git repository')) throw new Error('所选目录不属于 Git 仓库。')
    throw new Error('Git 无法读取该目录，请确认仓库可访问后重试。')
  }
}

async function changes(directory: string): Promise<ChangedFile[]> {
  const result = await runGit(directory, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames'])
  const files: ChangedFile[] = []
  for (const record of result.split('\0').filter(Boolean)) {
    const name = record.slice(3)
    const status = record.slice(0, 2)
    if (['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'].includes(status)) {
      files.push({ path: name, group: 'conflict', status })
    } else if (status === '??') {
      files.push({ path: name, group: 'untracked', status: '?' })
    } else {
      if (record[0] !== ' ') files.push({ path: name, group: 'staged', status: record[0] })
      if (record[1] !== ' ') files.push({ path: name, group: 'unstaged', status: record[1] })
    }
  }
  return files
}

export async function listWorktrees(repository: unknown): Promise<CmdWorktree[]> {
  const result = await runGit(await requireDirectory(repository), ['worktree', 'list', '--porcelain', '-z'])
  const trees: CmdWorktree[] = []
  for (const record of result.split('\0\0')) {
    const fields = record.split('\0')
    if (!fields[0].startsWith('worktree ') || fields.includes('bare')) continue
    const branch = fields.find(field => field.startsWith('branch refs/heads/'))?.slice('branch refs/heads/'.length)
    const head = fields.find(field => field.startsWith('HEAD '))?.slice(5, 13)
    trees.push({ path: path.normalize(fields[0].slice(9)), branch: branch ?? ('分离 HEAD · ' + (head ?? '')), changes: [] })
  }
  for (let start = 0; start < trees.length; start += 4) {
    await Promise.all(trees.slice(start, start + 4).map(async tree => {
      try { tree.changes = await changes(tree.path) }
      catch (error) { tree.error = (error as Error).message }
    }))
  }
  return trees
}

export async function readDiff(worktree: unknown, file: unknown, group: unknown): Promise<string> {
  const root = await requireDirectory(worktree)
  if (typeof file !== 'string' || !file || path.isAbsolute(file) || file.includes('\0')
    || file.split(win ? /[\\/]/ : '/').some(part => part === '..' || part === '.git')
    || typeof group !== 'string' || !['staged', 'unstaged', 'untracked', 'conflict'].includes(group)) throw new Error('无效的文件或变更类型。')
  if (!(await changes(root)).some(item => item.path === file && item.group === group)) {
    throw new Error('文件状态已变化，请刷新工作树。')
  }
  const options = ['-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--no-color']
  if (group === 'untracked') {
    const entry = await lstat(path.join(root, file))
    if (entry.isDirectory()) return '此项是未跟踪的目录，可在其所在仓库查看文件。'
    if (!entry.isFile() && !entry.isSymbolicLink()) return '此文件类型无法预览。'
    if (entry.size > 2 * 1024 * 1024) return '文件过大，请在 CMD 中查看。'
    return (await runGit(root, [...options, '--no-index', '--', '/dev/null', file], true)) || '空文件。'
  }
  return (await runGit(root, [...options, ...(group === 'staged' ? ['--cached'] : []), '--', file])) || '没有可显示的文本差异。'
}

export async function openCmd(directory: unknown, title: unknown): Promise<void> {
  if (!win) throw new Error('打开 CMD 需要 Windows。')
  const cwd = await requireDirectory(directory)
  if (typeof title !== 'string' || title.length > 512) throw new Error('无效的窗口标题。')
  const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')
  // Only the fixed startup command is parsed by CMD. Keep the selected path in
  // a quoted environment expansion and limit the title to inert characters.
  const caption = (title || path.basename(cwd) || 'CMD').replace(/[^\p{L}\p{N} ._/\-]/gu, ' ').slice(0, 180)
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$cmd = Join-Path $env:SystemRoot 'System32\\cmd.exe'",
    "$arguments = '/d /e:on /v:off /k title ' + $env:RESTX_CMD_TITLE + ' & pushd \"%RESTX_CMD_DIRECTORY%\"'",
    'Start-Process -FilePath $cmd -WorkingDirectory $env:SystemRoot -ArgumentList $arguments -WindowStyle Normal'
  ].join('\n')
  try {
    await execute(path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { cwd: system, windowsHide: true, timeout: 15000, env: { ...process.env, RESTX_CMD_DIRECTORY: cwd, RESTX_CMD_TITLE: caption } })
  } catch { throw new Error('无法启动 CMD，请检查 Windows 命令提示符是否可用。') }
}
