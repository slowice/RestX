import { useCallback, useEffect, useRef, useState } from 'react'
import { MessagesSquare, Check, Copy, ExternalLink, FileText, RefreshCw, Search } from 'lucide-react'
import { PageHeader } from '../../../platform/renderer/components/PageHeader'
import { stages, type Stage, type BoardItem, type Message, type Requirement, type Snapshot } from '../shared/api'
import './board.css'

const filters = ['全部', '待人工', '蓝区', '黄区', ...stages, '待确认']
const matchesFilter = (item: BoardItem, filter: string) =>
  filter === '全部' || item.stage === filter || item.owner === filter
const mrLabels = { merged: '已合入', closed: '已关闭 · 未合入', open: '待合入', unknown: '未核实' }

function currentStep(item: BoardItem) {
  if (item.owner === '待人工') return item.action || item.step
  if (item.manual && item.stage !== item.automaticStage) return item.step || item.action || '自动状态 · ' + item.automaticStage
  if (item.stage === '已完成') return '正式 MR 已全部合入'
  if (item.stage === '待合入') {
    if (item.mrs.some(m => m.state === 'closed')) return '存在已关闭但未合入的 MR'
    if (item.mrs.some(m => m.state === 'unknown')) return 'MR 状态待核实'
    return item.pending ? '还有正式 MR 待登记' : '等待正式 MR 合入'
  }
  return item.step || item.action || '步骤未记录'
}

function Status({ item }: { item: BoardItem }) {
  return <span className="rb-status">
    {item.owner !== '无' && <Badge owner={item.owner}/>}
    {(item.manual || item.stage !== '协作中') && <Badge owner={item.stage}/>}
    {item.manual && <small>手动</small>}
  </span>
}

function MergeRequests({ item }: { item: BoardItem }) {
  const [error, setError] = useState(false)
  if (!item.mrs.length) return item.stage === '待检视' ? <p>尚未登记正式 MR</p> : null
  return <>
    <div className="rb-label">正式 MR · 已合入 {item.mrs.filter(m => m.state === 'merged').length} / {item.mrs.length}</div>
    {item.mrs.map(m => <div className="rb-file" key={m.url}>
      <div>
        <button className="rb-mr" title={m.url} onClick={() => {
          setError(false)
          window.restx.relayBoard.openMr(m.url).catch(() => setError(true))
        }}>{m.url.replace('https://gitcode.com/', '').replace('/merge_requests/', ' !')} <ExternalLink size={13}/></button>
        <small>{mrLabels[m.state]}　{m.checkedAt && new Date(m.mergedAt || m.checkedAt).toLocaleString('zh-CN')}
          {m.state !== 'merged' && m.checkedAt && ' 核对'}</small>
      </div>
      <CopyButton value={m.url}/>
    </div>)}
    {item.pending && <p>还有必需的 MR 待登记。</p>}
    {error && <p role="alert">打开失败，请复制地址到浏览器查看。</p>}
  </>
}
const rounds = (item: Requirement) => [...new Set(item.messages.map(m => m.round))]
const field = (message: Message, key: string) =>
  message.body.split('\n').find(line => line.startsWith(key + '：'))?.slice(key.length + 1).trim() || ''

function Badge({ owner }: { owner: string }) {
  return <span className="rb-badge" data-owner={owner}>{owner}</span>
}

function CopyButton({ value, label = '复制地址' }: { value: string; label?: string }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('已复制')
    } catch { setStatus('复制失败') }
    setTimeout(() => setStatus(''), 1600)
  }
  return <button className="rb-copy" onClick={copy} title={value}>
    {status === '已复制' ? <Check size={13}/> : <Copy size={13}/>}{status || label}
  </button>
}

function MessageBody({ message }: { message: Message }) {
  const action = message.body.split('\n').filter(line => !/^(仓库|分支|文档|提交|轮次|获取)：/.test(line)).join('\n')
  if (!action || action === message.body) return <div className="rb-body">{message.body}</div>
  return <div className="rb-body">{action}
    <details className="rb-source">
      <summary>查看交接原文</summary>{message.body}
    </details>
  </div>
}

function Round({ messages }: { messages: Message[] }) {
  const newest = [...messages].reverse()
  const title = newest.map(m => field(m, '轮次')).find(Boolean)?.replace(/^第\s*\d+\s*轮\s*[：:·]?\s*/, '')
  const files = new Map<string, Message>()
  for (const message of messages) {
    const location = field(message, '获取') || field(message, '文档')
    if (location) files.set(location, message)
  }
  return <>
    <h3>{title || messages[0].round + ' 交接记录'}</h3>
    <div className="rb-label">交接产物 · {files.size}</div>
    {!files.size && <p>本轮未记录独立文档或附件，详见消息。</p>}
    {[...files].reverse().map(([location, message]) => {
      const path = field(message, '文档')
      const sha = field(message, '提交')
      return <div className="rb-file" key={location}>
        <FileText size={16}/>
        <div><strong title={path}>{path.split('/').pop() || '交接材料'}</strong>
          <small>#{message.seq}　{field(message, '分支')}　<code title={sha}>{sha.slice(0, 10)}</code></small>
          {!location.startsWith('https://') && <p>{location}</p>}
        </div>
        <CopyButton value={location}/>
      </div>
    })}
    <div className="rb-label">交接消息 · {messages.length}　最新在前</div>
    <div className="rb-timeline">{newest.map((message, index) =>
      <details key={message.seq} open={index === 0} data-owner={message.sender}>
        <summary><Badge owner={message.sender}/> <b>#{message.seq}　{message.kind}</b>
          <span>{field(message, '任务') || message.body.split('\n')[0]}</span>
        </summary>
        <MessageBody message={message}/>
      </details>)}</div>
  </>
}

const shortId = (id: string) => '[' + id.slice(4, 9) + ']'
const taskName = (item: BoardItem) => item.name.replace(/^(?:\[[\da-f]{5}\]|#[\da-f]{5})\s+/i, '')
const taskTitle = (item: BoardItem) => shortId(item.id) + ' ' + taskName(item)

function Sessions({ item, related, jump }: Pick<DetailProps, 'item' | 'related' | 'jump'>) {
  const [error, setError] = useState(false)
  const [current, ...history] = item.threads
  if (!current) return <div className="rb-session rb-session-label"><small>未关联本机会话 · 使用需求流水线接手后自动关联</small>
    <CopyButton value={taskTitle(item)} label="复制统一标题"/></div>
  function row(thread: typeof current) {
    return <div className="rb-thread" key={thread.id}>
      <MessagesSquare size={16}/>
      <span title={thread.id}>{thread.title}</span>
      <button className="rb-mr" onClick={async () => {
        setError(false)
        try { await window.restx.relayBoard.openThread(item.id, thread.id) }
        catch { setError(true) }
      }}>打开会话 <ExternalLink size={12}/></button>
      <CopyButton value={thread.id} label="复制 ID"/>
    </div>
  }
  return <div className="rb-session">
    <div className="rb-session-label"><small>本机 Codex 会话</small>
      {current.title !== taskTitle(item) && <CopyButton value={taskTitle(item)} label="复制统一标题"/>}
    </div>
    {row(current)}
    {!!related.length && <div className="rb-related">共用会话
      {related.map(r => <button className="rb-mr" key={r.id} onClick={() => jump(r.id)}>
        {taskTitle(r)}
      </button>)}
    </div>}
    {!!history.length && <details><summary>历史会话 · {history.length}</summary>{history.map(row)}</details>}
    {error && <p role="alert">打开失败，请核对本机 Codex 和会话关联。</p>}
  </div>
}

type DetailProps = { related: BoardItem[]; jump: (id: string) => void; item: BoardItem; busy: boolean; change: (stage: Stage | null) => void }

function Detail({ item, busy, change, related, jump }: DetailProps) {
  const [picked, pick] = useState('')
  const all = rounds(item)
  const round = all.includes(picked) ? picked : all.at(-1)
  const messages = item.messages.filter(m => m.round === round)
  return <section className="rb-detail">
    <small>{item.repository}　/　{item.id}</small>
    <h2><span className="rb-code">{shortId(item.id)}</span> {taskName(item)}</h2>
    <Sessions item={item} related={related} jump={jump}/>
    <div className="rb-stage">
      <label>任务单状态
        <select value={item.manual ? item.stage : ''} disabled={busy}
          onChange={event => change(stages.find(s => s === event.target.value) ?? null)}>
          <option value="">自动 · {item.automaticStage}</option>
          {stages.map(stage => <option key={stage} disabled={stage === '已完成' && item.automaticStage !== '已完成'}>
            {stage}
          </option>)}
        </select>
      </label>
      {item.manual && <button className="rb-copy" disabled={busy} onClick={() => change(null)}>恢复自动 · {item.automaticStage}</button>}
      <small>手动设置仅影响本机看板。全部必需 MR 合入后才可标为已完成。</small>
    </div>
    <div className="rb-current" data-owner={item.owner}>
      <div><Status item={item}/><strong>{item.owner === '待人工' ? item.step : currentStep(item)}</strong></div>
      {item.inferred && <small>根据最新交接推断，等待本机更新步骤</small>}
      {item.action && <p>{item.action}</p>}
      {item.reply && <p>回复方式　{item.reply}</p>}
      <small>{item.updated ? new Date(item.updated).toLocaleString('zh-CN', { hour12: false }) + ' 交接更新' : '更新时间未知'}</small>
    </div>
    <MergeRequests item={item}/>
    {item.warning && <p role="alert">{item.warning}</p>}
    <div className="rb-label">交接历程 · {all.length} 轮 / {item.messages.length} 条消息</div>
    <div className="rb-rounds">{all.map(r =>
      <button key={r} aria-pressed={r === round} onClick={() => pick(r)}>{r}</button>)}</div>
    {messages.length > 0 ? <Round key={round} messages={messages}/> : <p>还没有可读取的交接消息。</p>}
  </section>
}

export default function RelayBoard() {
  const [data, setData] = useState<Snapshot>({ items: [], errors: [] })
  const [updated, setUpdated] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [selected, select] = useState('')
  const [filter, setFilter] = useState('全部')
  const [query, search] = useState('')
  const refresh = useCallback(async (edit?: { id: string; stage: Stage | null }) => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      if (edit) await window.restx.relayBoard.setStage(edit.id, edit.stage)
      const next = await window.restx.relayBoard.snapshot()
      if (next.items.some(row => !Array.isArray(row.threads))) {
        next.errors.push('请重启 RestX 以加载本机会话关联。')
        next.items = next.items.map(row => ({ ...row, threads: row.threads ?? [] }))
      }
      setData(next)
      if (edit) {
        select(edit.id)
        const changed = next.items.find(row => row.id === edit.id)
        if (changed) setFilter(old => matchesFilter(changed, old) ? old : '全部')
      }
      setUpdated(new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    } catch {
      setData(old => ({ ...old, errors: [edit ? '状态更新未确认，请刷新后核对。' : '刷新失败，当前数据可能已过期。'] }))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = setInterval(refresh, 15000)
    return () => clearInterval(timer)
  }, [refresh])

  const matches = data.items.filter(item => [taskTitle(item), item.id, '#' + item.id.slice(4, 9), ...item.threads.flatMap(t => [t.title, t.id]), item.repository, ...item.mrs.map(m => m.url)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const list = matches.filter(item => matchesFilter(item, filter))
  const item = list.find(i => i.id === selected) || list[0]
  return <div className="page rb">
    <PageHeader title="黄蓝协作" description="本机 Skill 进度与交接归档 · 每 15 秒刷新" actions={
      <><small>{updated && updated + ' 读取'}</small><button className="button" disabled={busy} onClick={() => void refresh()}>
        <RefreshCw size={14}/>刷新</button></>}/>
    {data.errors.map(error => <p key={error} role="alert">{error}</p>)}
    <div className="rb-tools">
      <label><Search size={15}/><input placeholder="搜索需求、编号或会话" aria-label="搜索需求" value={query} onChange={e => search(e.target.value)}/></label>
      {filters.map(f => {
        const count = matches.filter(i => matchesFilter(i, f)).length
        return (f !== '待确认' || count || f === filter) ?
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} <b>{count}</b></button> : null
      })}
    </div>
    {item ? <div className="rb-layout">
      <div className="rb-list">{list.map(i => <button key={i.id} aria-pressed={i === item} onClick={() => { select(i.id); document.querySelector('.rb')?.scrollIntoView() }}>
        <div><Status item={i}/><small>{rounds(i).length} 轮 · {i.messages.length} 条</small></div>
        <strong><span className="rb-code">{shortId(i.id)}</span> {taskName(i)}</strong>
        <small className="rb-chat"><MessagesSquare size={13}/>{i.threads[0]?.title || '未关联本机会话'}</small>
        <p>{currentStep(i)}</p>
        {!!i.mrs.length && <small>{i.mrs.map(m => '!' + m.url.split('/').pop()).join(' · ')}</small>}
      </button>)}</div>
      <Detail related={data.items.filter(other => other.id !== item.id && item.threads.length > 0 && other.threads[0]?.id === item.threads[0].id)}
        jump={id => { search(''); setFilter('全部'); select(id) }} key={item.id} item={item} busy={busy} change={stage => void refresh({ id: item.id, stage })}/>
    </div> : <p className="rb-empty">{busy ? '正在读取…' : data.items.length ? '没有匹配的需求' : '未发现本机交接记录，请确认 Skill 已在本机保存需求进度。'}</p>}
  </div>
}
