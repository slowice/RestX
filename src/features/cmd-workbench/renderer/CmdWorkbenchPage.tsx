import { useCallback, useEffect, useRef, useState } from 'react'
import { FolderOpen, GitBranch, RefreshCw, Terminal } from 'lucide-react'
import { PageHeader } from '../../../platform/renderer/components/PageHeader'
import type { ChangedFile, ChangeGroup, CmdWorktree } from '../shared/api'
import './workbench.css'

const repositoryKey = 'restx.cmd-workbench.repository'
const namesKey = 'restx.cmd-workbench.names'
const groupLabels: Record<ChangeGroup, string> = { conflict: '待解决冲突', staged: '已暂存', unstaged: '未暂存', untracked: '新增文件' }

function readNames(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(namesKey) ?? '{}')
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch { return {} }
}

function message(error: unknown) {
  return error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : '操作失败，请重试。'
}

function Changes({ tree }: { tree: CmdWorktree }) {
  const [selected, setSelected] = useState<ChangedFile | null>(null)
  const [patch, setPatch] = useState('')
  useEffect(() => {
    let current = true
    if (selected) {
      setPatch('正在读取差异…')
      window.restx.cmdWorkbench.diff(tree.path, selected.path, selected.group)
        .then(value => { if (current) setPatch(value) })
        .catch(error => { if (current) setPatch(message(error)) })
    }
    return () => { current = false }
  }, [tree, selected])
  return <div className="cmd-changes">
    <div>{(Object.keys(groupLabels) as ChangeGroup[]).map(group => {
      const files = tree.changes.filter(file => file.group === group)
      return files.length > 0 && <section key={group}><h3>{groupLabels[group]} · {files.length}</h3>
        {files.map(file => <button type="button" key={file.path} className="cmd-file"
          aria-pressed={selected?.path === file.path && selected.group === group}
          onClick={() => setSelected(file)}><code>{file.status}</code>{file.path}</button>)}
      </section>
    })}</div>
    {selected && <div><h3>{groupLabels[selected.group]} · {selected.path}</h3><pre tabIndex={0}>{patch}</pre></div>}
  </div>
}

export default function CmdWorkbenchPage() {
  const api = window.restx.cmdWorkbench
  const [repository, setRepository] = useState(() => localStorage.getItem(repositoryKey) || '')
  const activeRepository = useRef(repository)
  const [directory, setDirectory] = useState(repository)
  const [trees, setTrees] = useState<CmdWorktree[]>([])
  const [names, setNames] = useState(readNames)
  const [expanded, setExpanded] = useState('')
  const [busy, setBusy] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [notice, setNotice] = useState('')
  const [readError, setReadError] = useState('')
  const request = useRef(0)

  const load = useCallback(async (target: string) => {
    const id = ++request.current
    setBusy(true)
    setReadError('')
    try {
      const result = await api.list(target)
      if (request.current !== id) return
      setTrees(result)
      activeRepository.current = target
      setRepository(target)
      localStorage.setItem(repositoryKey, target)
    } catch (error) {
      if (request.current === id) {
        if (activeRepository.current === target) setTrees([])
        setReadError(message(error))
      }
    } finally { if (request.current === id) setBusy(false) }
  }, [api])

  useEffect(() => {
    const refresh = () => { if (activeRepository.current) void load(activeRepository.current) }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { window.removeEventListener('focus', refresh); request.current++ }
  }, [load])

  async function browse() {
    try {
      const picked = await api.chooseDirectory()
      if (picked) { setDirectory(picked); setNotice('') }
    } catch (error) { setNotice(message(error)) }
  }

  function taskTitle(tree: CmdWorktree) {
    return names[tree.path] ? names[tree.path] + ' - ' + tree.branch : tree.branch
  }

  async function open(target: string, title = '') {
    setLaunching(true)
    try {
      await api.open(target, title)
      setNotice('已打开 CMD · ' + target)
    } catch (error) { setNotice(message(error)) }
    finally { setLaunching(false) }
  }

  const target = directory.trim().replace(/^"(.*)"$/, '$1')
  return <div className="page cmd-workbench">
    <PageHeader title="CMD 工作台" description="在指定目录打开命令提示符，按工作树查看本地代码改动。" />
    <section className="cmd-launch">
      <label htmlFor="cmd-directory">工作目录</label>
      <div className="cmd-controls"><input id="cmd-directory" value={directory} placeholder="粘贴文件夹的完整路径"
        onChange={event => { setDirectory(event.target.value); setNotice('') }} />
        <button className="button" onClick={browse}><FolderOpen size={15} />选择文件夹</button>
        <button className="button primary" disabled={!target || launching || !api.windows} onClick={() => void open(target)}>
          <Terminal size={15} />打开 CMD</button>
        <button className="button" disabled={!target || busy} onClick={() => void load(target)}>查看工作树</button>
      </div>
      {!api.windows && <p>打开 CMD 需要 Windows。</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
    <div className="cmd-heading"><h2>工作树</h2>
      {repository && <button className="button" disabled={busy} onClick={() => void load(repository)}><RefreshCw size={14} />刷新</button>}
    </div>
    {repository && <p className="cmd-path">{repository}</p>}
    {readError && <p role="alert">{readError}</p>}
    {busy && <p role="status">正在读取工作树…</p>}
    {!trees.length && !busy && !readError && <p>{repository ? '没有可用的工作树。' : '选择 Git 仓库或其子目录，再点击「查看工作树」。'}</p>}
    {trees.map(tree => {
      const count = new Set(tree.changes.map(file => file.path)).size
      return <article className="cmd-tree" key={tree.path}>
        <div className="cmd-row"><div className="cmd-identity"><strong><GitBranch size={16} />{tree.branch}</strong>
          <div className="cmd-path">{tree.path}</div></div>
          <input aria-label={'任务名 · ' + tree.path} placeholder="任务名" maxLength={100}
            value={names[tree.path] ?? ''} onChange={event => {
              const next = { ...names, [tree.path]: event.target.value }
              setNames(next)
              localStorage.setItem(namesKey, JSON.stringify(next))
            }}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          <button className="button" disabled={!count} aria-expanded={expanded === tree.path}
            onClick={() => setExpanded(expanded === tree.path ? '' : tree.path)}>
            {tree.error ? '不可用' : count ? count + ' 个文件有改动' : '工作树干净'}</button>
          <button className="button" disabled={!api.windows || launching} onClick={() => void open(tree.path, taskTitle(tree))}><Terminal size={14} />打开 CMD</button>
        </div>
        {tree.error && <p role="alert">{tree.error}</p>}
        {expanded === tree.path && count > 0 && <Changes tree={tree} />}
      </article>
    })}
  </div>
}
