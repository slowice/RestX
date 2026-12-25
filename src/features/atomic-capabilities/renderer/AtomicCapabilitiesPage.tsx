import { isMatrixId } from '../shared/matrix'
import { MatrixPanel } from './MatrixPanel'
import { useEffect, useState } from 'react'
import { Atom, Play, Search } from 'lucide-react'
import { PageHeader } from '../../../platform/renderer/components/PageHeader'
import { Resources, type ResourceValues } from './Resources'
import { CommitPanel } from './CommitPanel'
import { atomicCapabilities, mrExamples } from '../shared'
import type { AtomicCapability } from '../shared/define'
import './feature.css'

const entries = Object.entries<AtomicCapability>(atomicCapabilities)

export function AtomicCapabilitiesPage() {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const terms = query.trim().toLowerCase().split(/\s+/)
  const matches = entries.filter(([id, capability]) => {
    const text = [id, capability.name, capability.description, ...capability.tags].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  })
  const active = matches.find(([id]) => id === selected) ?? matches[0]

  return (
    <section className="page atomic-page">
      <PageHeader title="原子能力" description="按任务查找可复用的能力，查看调用示例并运行。" />
      <label className="atomic-search">
        <Search size={17} />
        <input type="search" aria-label="搜索原子能力" placeholder="搜索名称、用途、标签或 ID"
          value={query} onChange={event => setQuery(event.target.value)} />
        <span>{matches.length} 项</span>
      </label>
      {!entries.length ? (
        <div className="atomic-empty">
          <Atom size={36} strokeWidth={1.5} />
          <h2>还没有注册原子能力</h2>
          <p>在 <code>src/features/atomic-capabilities/shared/index.ts</code> 注册第一项能力后，即可在这里搜索和试运行。</p>
          <details>
            <summary>如何接入新能力</summary>
            <ol>
              <li>在 shared 目录中用 defineCapability 定义名称、用途、标签和示例输入。</li>
              <li>用 parse 校验输入，用 execute 实现可安全重复运行的逻辑。</li>
              <li>以唯一 ID 加入 atomicCapabilities。其他特性在 requires 中声明 atomic-capabilities.renderer 后即可调用。</li>
            </ol>
          </details>
        </div>
      ) : !active ? (
        <div className="atomic-empty">
          <h2>没有匹配的能力</h2>
          <button className="button" onClick={() => setQuery('')}>清空搜索</button>
        </div>
      ) : (
        <div className="atomic-layout">
          <div className="atomic-list">
            {matches.map(([id, item]) => (
              <button key={id} aria-pressed={active[0] === id} onClick={() => setSelected(id)}>
                <strong>{item.name}</strong>
                <code>{id}</code>
              </button>
            ))}
          </div>
          <CapabilityDetail key={active[0]} id={active[0]} item={active[1]} />
        </div>
      )}
    </section>
  )
}

function CapabilityDetail({ id, item }: { id: string; item: AtomicCapability }) {
  const [defaults, setDefaults] = useState<ResourceValues>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    window.restx.atomic.resources(id).then(values => {
      if (active) setDefaults(values)
    }).catch(reason => {
      if (active) { setError(reason.message); setDefaults({}) }
    })
    return () => { active = false }
  }, [id])

  return (
    <article className="atomic-detail">
      <h2>{item.name}</h2>
      <p>{item.description}</p>
      {item.tags.map(tag => <span className="pill" key={tag}>{tag}</span>)}
      {error && <p role="alert">{error}</p>}
      {!defaults ? <p>正在加载测试资源…</p> : id === 'github.commit'
        ? <CommitPanel defaults={defaults} />
        : isMatrixId(id) ? <MatrixPanel id={id} defaults={defaults} />
        : <Runner id={id} item={item} defaults={defaults} />}
    </article>
  )
}

function Runner({ id, item, defaults }: { id: string; item: AtomicCapability; defaults: ResourceValues }) {
  const [resources, setResources] = useState(defaults)
  const [branches, setBranches] = useState<string[]>([])
  const [actual, setActual] = useState<{ head: string; base: string }>()
  const [template, setTemplate] = useState(0)
  const isMR = id === 'gitcode.mr'
  const action = isMR ? mrExamples[template].input.action : ''
  const creating = action === 'create'
  const keys = item.resources.map(field => field.key)
  function parameters(index: number) {
    const value = isMR ? mrExamples[index].input : item.example
    if (!keys.length || !value || typeof value !== 'object') return JSON.stringify(value, null, 2)
    return JSON.stringify(Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key) && (!isMR || key !== 'action'))), null, 2)
  }
  const [input, setInput] = useState(() => parameters(0))
  const [running, setRunning] = useState(false)
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')

  function clear() {
    setError('')
    setOutput('')
    setActual(undefined)
  }

  function change(key: string, value: string) {
    clear()
    if (key === 'repository') setBranches([])
    setResources(key === 'repository' && isMR ? { repository: value } : { ...resources, [key]: value })
  }

  function request() {
    const value = JSON.parse(input)
    if (!keys.length) return value
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('请输入 JSON 对象。')
    if (isMR) return { ...value, action, repository: resources.repository, ...(creating && { head: resources.head, base: resources.base }) }
    return { ...value, ...resources }
  }

  async function perform(task: () => Promise<void>) {
    clear()
    setRunning(true)
    try {
      await task()
    } catch (reason) {
      setError(reason instanceof SyntaxError ? '请检查 JSON 格式。' : reason instanceof Error ? reason.message : '操作未完成。')
    } finally {
      setRunning(false)
    }
  }

  async function choose() {
    const path = await window.restx.atomic.chooseRepository()
    if (!path) return
    const info = await window.restx.atomic.localRepository(path)
    if (!info.remote) throw new Error('该仓库的 origin 未指向 GitCode，请手动填写。')
    setResources({ repository: info.remote, head: info.branch, base: '' })
    setBranches(info.branches)
  }

  let example: string
  try { example = JSON.stringify(request(), null, 2) } catch { example = JSON.stringify(item.example, null, 2) }

  return (
    <>
      <Resources fields={item.resources} values={resources} disabled={running} change={change}
        options={{ head: branches, base: branches }}
        actions={<>
          {isMR && <button className="button compact" onClick={() => perform(choose)}>从本地仓库识别</button>}
          {!!Object.keys(defaults).length && <button className="button compact" onClick={() => {
            clear(); setResources(defaults); setBranches([])
          }}>恢复测试资源</button>}
        </>}>
        {isMR && !creating && <p>分支用于创建 MR。{action === 'editComment' ? '编辑评论按仓库和评论 ID 定位。' : '已有 MR 按仓库和编号定位。'}</p>}
      </Resources>
      {isMR && <label className="atomic-field">操作
        <select disabled={running} value={template} onChange={event => {
          const index = Number(event.target.value)
          clear()
          setTemplate(index)
          setInput(parameters(index))
        }}>
          {mrExamples.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
        </select>
      </label>}
      <h3><label htmlFor="atomic-input">操作参数 JSON</label></h3>
      <textarea id="atomic-input" spellCheck={false} disabled={running} value={input}
        onChange={event => { clear(); setInput(event.target.value) }} />
      <button className="button primary" disabled={running} onClick={() => perform(async () => {
        setOutput(JSON.stringify(await item.run(request()), null, 2))
      })}>
        <Play size={14} />{running ? '运行中…' : isMR ? '执行操作' : '试运行'}
      </button>
      {isMR && !creating && action !== 'editComment' &&
        <button className="button" disabled={running} onClick={() => perform(async () => {
          setActual(await window.restx.atomic.mrBranches(resources.repository, request().number))
        })}>读取 MR 分支</button>}
      <button className="button" disabled={running} onClick={() => { clear(); setInput(parameters(template)) }}>恢复参数</button>
      {actual && <p>实际 MR 分支　{actual.head} → {actual.base}</p>}
      {error && <p role="alert">{error}</p>}
      {output && <div role="status"><h3>运行结果</h3><pre>{output}</pre></div>}
      <h3>调用示例</h3>
      <p>在消费特性的 requires 中声明 <code>atomic-capabilities.renderer</code>。</p>
      <pre>{`import { atomicCapabilities } from '../../atomic-capabilities/shared'

const result = await atomicCapabilities[${JSON.stringify(id)}].run(${example})`}</pre>
    </>
  )
}
