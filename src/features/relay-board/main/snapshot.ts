import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile, lstat, readFile, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, relative, resolve, sep } from 'node:path'
import { getRestxStorageLayout } from '../../../platform/main/storage'
import { stages, type Stage, type BoardItem, type Message, type Requirement, type Snapshot, type Delivery } from '../shared/api'
import { delivery } from './delivery'

const roots = ['blue-yellow-development-loop', 'blue-yellow', 'relay']
const idPattern = /^REQ-[A-F0-9]{12}$/
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

async function directories(path: string) {
  try {
    return (await readdir(path, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

async function read(path: string) {
  try {
    const stat = await lstat(path)
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error('文件不可用')
    return (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw error
  }
}

function record(json: string, id: string): Record<string, unknown> {
  if (!json) return {}
  const value = JSON.parse(json)
  if (value?.id !== id) throw new Error('编号不一致')
  return value
}

// The same request is archived both before and after a reply. Sequence numbers
// identify messages, while round numbers group corrections and follow-ups.
function history(source: string, id: string) {
  const entries = new Map<number, Message>()
  let name = ''
  let conflict = false
  for (const block of source.matchAll(/^【需求】(.+)\n([\s\S]*?)^========== END (REQ-[A-F0-9]{12}) ==========$/gm)) {
    if (block[3] !== id || !block[2].startsWith(id + ' ')) continue
    name = block[1].trim()
    const headers = [...block[2].matchAll(/^(REQ-[A-F0-9]{12}) (R\d+) #(\d+) (实现方|集成验证方) (交接|提议完成|确认完成)$/gm)]
    headers.forEach((header, index) => {
      if (header[1] !== id) return
      const seq = Number(header[3])
      const body = block[2].slice(header.index! + header[0].length, headers[index + 1]?.index).trim()
      const sender = header[4] === '实现方' ? '蓝区' : '黄区'
      const previous = entries.get(seq)
      if (previous && (previous.body !== body || previous.sender !== sender || previous.round !== header[2] || previous.kind !== header[5])) {
        conflict = true
        return
      }
      entries.set(seq, { seq, round: header[2], sender, kind: header[5], body })
    })
  }
  return { entries, name, conflict }
}

async function requirement(dir: string, repository: string, role: string, id: string): Promise<Requirement> {
  const load = async (file: string) => record(await read(join(dir, file)), id)
  const [user, state, last, local, board] = await Promise.all([
    load('user-action.json'), load('state.json'), load('last.json'), read(join(dir, 'handoff.md')), load('board.json')
  ])
  let source = local
  if (board.id) {
    if (board.version !== 1 || !Array.isArray(board.history) || !board.history.every(entry => typeof entry === 'string')) {
      throw new Error('进度格式异常')
    }
    source += '\n' + board.history.join('\n')
  }
  const warnings: string[] = []
  // Only follow a workspace Markdown reference matching the declared document.
  const archive = text(state.archivePath || state.archive)
  const workspace = text(state.workdir || state.worktree)
  const document = text(state.document || state.doc)
  if (archive && workspace && document && archive.endsWith('.md') &&
      resolve(archive) === resolve(workspace, document) && !archive.startsWith('\\\\') && !archive.startsWith('//')) {
    try {
      const path = await realpath(archive)
      const subpath = relative(await realpath(workspace), path)
      if (subpath === document.split('/').join(sep) && !subpath.startsWith('..')) source += '\n' + await read(path)
    } catch { warnings.push('工作目录中的交接文档暂不可读') }
  }
  const { entries, name, conflict } = history(source, id)
  if (conflict) warnings.push('同一序号存在不同记录，请核对归档')
  const userTime = Date.parse(text(user.updatedAt)) || 0
  const boardTime = Date.parse(text(board.updatedAt)) || 0
  const pending = user.waitingForUser === true
  const freshMessage = boardTime > userTime && !pending
  const step = freshMessage ? [board.round, '#' + board.seq, text(board.sender) + '已发送' + text(board.state)].join(' ')
    : pending || role === 'board' ? text(user.step) : text(state.phase || state.step) || text(user.step)
  const seq = Number(board.seq ?? state.lastSeq ?? state.seq ?? last.seq)
  let title = text(board.name || state.name || user.name) || name
  // Only include the current outgoing file when delivery was recorded.
  const file = basename(text(state.outbox))
  if (Number.isSafeInteger(seq) && seq > 0 && !entries.has(seq) && /已送达|已发送/.test(text(state.phase || state.step)) &&
      /^message[-\w]*\.txt$/i.test(file)) {
    const [first, ...lines] = (await read(join(dir, file))).trim().split('\n')
    const body = lines.join('\n')
    const number = body.match(/^轮次：第\s*(\d+)\s*轮/m)?.[1]
    const round = text(state.phase || state.step).match(/R\d+/)?.[0] || (number && 'R' + number.padStart(2, '0'))
    if (round && body && first && (!title || first === title)) {
      title = first
      entries.set(seq, { seq, round, body, sender: /^(blue|implementation)$/i.test(role) ? '蓝区' : '黄区',
        kind: text(state.phase || state.step).includes('提议完成') ? '提议完成' : '交接' })
    }
  }
  const messages = [...entries.values()].sort((a, b) => a.seq - b.seq)
  const latest = messages.at(-1)
  if (messages.some((m, i) => m.seq !== i + 1) || seq > (latest?.seq ?? 0)) warnings.push('部分消息缺失，仅展示可读取的记录')
  const actor = freshMessage ? '' : text(user.owner)
  const archived = last.state === '归档结束' || board.closed === true
  const proposal = messages.at(-2)
  const handoffConfirmed = archived || (latest?.kind === '确认完成' && latest.sender === '黄区' &&
    proposal?.kind === '提议完成' && proposal.sender === '蓝区' &&
    proposal.round === latest.round && proposal.seq === latest.seq - 1 && !conflict && !(seq > latest.seq))
  const owner = pending ? '待人工' : handoffConfirmed ? '无'
    : /实现方|实现助手|蓝区|^blue$/i.test(actor) ? '蓝区'
    : /集成验证|黄区|^yellow$/i.test(actor) ? '黄区'
    : freshMessage && latest && !conflict && !/^回报：本条仅同步状态，无需回复。/m.test(latest.body)
      ? latest.sender === '蓝区' ? '黄区' : '蓝区' : '待确认'
  const task = latest?.body.match(/^任务：(.+)$/m)?.[1]
  const next = owner === '黄区' && task ? task : owner === '蓝区' ? '等待实现方处理回报' : '等待本机更新具体步骤'
  return {
    id, repository, name: title || id, messages, owner, handoffConfirmed, inferred: freshMessage && !handoffConfirmed,
    step: handoffConfirmed && !pending ? archived ? '交接已归档' : '双方已确认交接' : step,
    action: handoffConfirmed && !pending ? '' : freshMessage ? next : text(user.action),
    reply: owner === '待人工' ? text(user.reply) : '',
    updated: Math.max(boardTime, userTime, Date.parse(text(last.updatedAt || state.deliveredAt)) || 0),
    warning: warnings.join(' · ')
  }
}

function combine(previous: Requirement, item: Requirement): Requirement {
  // First observation after an upgrade is not a new handoff.
  const sameSequence = previous.messages.at(-1)?.seq === item.messages.at(-1)?.seq
  const preferExplicit = sameSequence && previous.inferred !== item.inferred
  const current = preferExplicit ? (previous.inferred ? item : previous)
    : previous.updated >= item.updated ? previous : item
  const entries = new Map(previous.messages.map(m => [m.seq, m]))
  let conflict = false
  for (const message of item.messages) {
    const old = entries.get(message.seq)
    if (old && (old.body !== message.body || old.sender !== message.sender || old.round !== message.round || old.kind !== message.kind)) {
      conflict = true
    } else entries.set(message.seq, message)
  }
  const messages = [...entries.values()].sort((a, b) => a.seq - b.seq)
  const warnings = new Set([previous.warning, item.warning].filter(Boolean))
  if (messages.every((m, i) => m.seq === i + 1)) warnings.delete('部分消息缺失，仅展示可读取的记录')
  if (conflict) warnings.add('不同目录的同序号记录冲突，请核对归档')
  return { ...current, messages, warning: [...warnings].join(' · ') }
}

const stageDir = () => join(getRestxStorageLayout().config, 'relay-board')
const stagePath = (id: string) => join(stageDir(), id + '.json')
const isStage = (value: unknown): value is Stage => stages.some(stage => stage === value)

export async function setStage(id: unknown, stage: unknown) {
  if (typeof id !== 'string' || !idPattern.test(id) || (stage !== null && !isStage(stage))) {
    throw new Error('需求编号或状态无效')
  }
  const item = (await snapshot()).items.find(row => row.id === id)
  if (!item || (stage === '已完成' && item.automaticStage !== '已完成')) {
    throw new Error('需求不存在或尚未核实全部 MR 合入')
  }
  const path = stagePath(id)
  try {
    if (stage === null) {
      await rm(path, { force: true })
      return
    }
    await mkdir(stageDir(), { recursive: true, mode: 0o700 })
    const temp = path + '.' + randomUUID()
    try {
      await writeFile(temp, JSON.stringify({ id, stage }), { flag: 'wx', mode: 0o600 })
      await rename(temp, path)
    } finally {
      await rm(temp, { force: true })
    }
  } catch {
    throw new Error('无法保存看板状态')
  }
}

async function localTitles() {
  const titles = new Map<string, string>()
  try {
    const index = await read(join(homedir(), '.codex', 'session_index.jsonl'))
    for (const line of index.split('\n')) {
      if (!line) continue
      try {
        const entry = JSON.parse(line)
        if (text(entry.thread_name)) titles.set(entry.id, text(entry.thread_name))
      } catch { /* Ignore a partial index line while Codex is writing. */ }
    }
  } catch { /* Thread links work without the optional local title index. */ }
  return titles
}

export async function snapshot(): Promise<Snapshot> {
  const items = new Map<string, Requirement>()
  const errors: string[] = []
  for (const root of roots) {
    const path = join(homedir(), '.codex', root)
    try {
      for (const repo of await directories(path)) {
        for (const role of await directories(join(path, repo))) {
          const parent = join(path, repo, role)
          for (const id of (await directories(parent)).filter(id => idPattern.test(id))) {
            try {
              const item = await requirement(join(parent, id), repo, role, id)
              const previous = items.get(id)
              items.set(id, previous ? combine(previous, item) : item)
            } catch { errors.push(id + ' 进度记录不可读或格式异常') }
          }
        }
      }
    } catch { errors.push(root + ' 目录读取失败') }
  }
  const titles = await localTitles()
  const result: BoardItem[] = []
  for (const item of items.values()) {
    const path = join(homedir(), '.codex', 'blue-yellow-development-loop', 'deliveries', item.id + '.json')
    let auto: Delivery
    try {
      auto = delivery(record(await read(path), item.id), item.handoffConfirmed)
    } catch {
      errors.push(item.id + ' 的 MR 记录异常，暂不能判断合入状态')
      auto = delivery({}, item.handoffConfirmed)
    }
    let override: Stage | undefined
    try {
      const saved = record(await read(stagePath(item.id)), item.id)
      if (saved.id) {
        if (!isStage(saved.stage)) throw new Error('状态无效')
        if (saved.stage !== '已完成' || auto.stage === '已完成') override = saved.stage
      }
    } catch { errors.push(item.id + ' 手动状态不可读，已按自动状态显示') }
    let threads: BoardItem['threads'] = []
    try {
      const file = join(homedir(), '.codex', 'blue-yellow-development-loop', 'sessions', item.id + '.json')
      const data = record(await read(file), item.id)
      if (data.id) {
        if (!Array.isArray(data.threads)) throw new Error()
        threads = data.threads.map(id => {
          if (typeof id !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error()
          return { id, title: titles.get(id) || '会话 ' + id.slice(-8) }
        })
      }
    } catch { errors.push(item.id + ' 本机会话关联不可读') }
    result.push({ ...item, threads, ...auto, automaticStage: auto.stage, manual: !!override, stage: override ?? auto.stage })
  }
  const priority = (item: BoardItem) => item.owner === '待人工' ? 0
    : item.stage === '已完成' || item.stage === '无需合入' ? 2 : 1
  return { items: result.sort((a, b) => priority(a) - priority(b) || b.updated - a.updated), errors }
}
