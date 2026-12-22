import { useEffect, useState } from 'react'
import { FolderOpen, GitMerge } from 'lucide-react'
import { atomicCapabilities, cherryPick } from '../shared'
import type { CommitPreview } from '../shared/api'
import { commitLink } from '../shared/inputs'
import { Resources } from './Resources'

const capability = atomicCapabilities['github.commit']

export function CommitPanel({ defaults }: { defaults: Record<string, string> }) {
  const [url, setUrl] = useState('')
  const [repository, setRepository] = useState(defaults.repository ?? '')
  const [preview, setPreview] = useState<CommitPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [branch, setBranch] = useState('')
  const source = commitLink.exec(url.trim())
  useEffect(() => {
    setBranch('')
    if (!repository.trim()) return
    let current = true
    const timer = setTimeout(() => {
      window.restx.atomic.localRepository(repository.trim()).then(info => {
        if (current) setBranch(info.branch || '分离 HEAD，无法合入')
      }).catch(() => { if (current) setBranch('无法读取，请检查仓库路径') })
    }, 250)
    return () => { current = false; clearTimeout(timer) }
  }, [repository])

  function reset() {
    setPreview(null)
    setError('')
    setNotice('')
  }

  async function perform(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await task()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作未完成。')
    } finally {
      setBusy(false)
    }
  }

  function read() {
    reset()
    return perform(async () => setPreview(await capability.run({ url, repository })))
  }

  function apply(previewId: string) {
    setPreview(null)
    return perform(async () => {
      const result = await cherryPick(previewId)
      setNotice(result ? `已在 ${result.branch} 创建本地提交 ${result.commit}` : '已取消合入。')
    })
  }

  return (
    <>
      <label className="atomic-field">GitHub 提交链接
        <input disabled={busy} value={url} placeholder="https://github.com/owner/repo/commit/…"
          onChange={event => { reset(); setUrl(event.target.value) }} />
      </label>
      <Resources fields={capability.resources} disabled={busy}
        values={{ source: source ? source[1] + '/' + source[2] : '等待提交链接',
          sha: preview?.sha ?? source?.[3] ?? '等待提交链接', repository,
          branch: preview?.target?.branch || branch || (repository ? '正在读取…' : '未选择本地仓库') }}
        change={(_, value) => { reset(); setRepository(value) }}
        actions={<><button className="button compact" onClick={() => perform(async () => {
          const folder = await window.restx.atomic.chooseRepository()
          if (folder) { reset(); setRepository(folder) }
        })}><FolderOpen size={15} />选择本地仓库</button>
          {defaults.repository && <button className="button compact" onClick={() => {
            reset(); setRepository(defaults.repository)
          }}>恢复测试仓库</button>}
          <button className="button compact" onClick={() => { reset(); setUrl(capability.example.url) }}>
            填入示例链接
          </button></>} />
      <button className="button primary" disabled={busy || !url.trim()} onClick={read}>{busy ? '处理中…' : '预览提交'}</button>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {preview && <>
        <h3>{preview.message}</h3>
        <p>{preview.author} · {preview.sha}</p>
        <pre className="atomic-diff">{preview.diff}</pre>
        {preview.target && <>
          <p>目标分支 <strong>{preview.target.branch}</strong> · {preview.target.head.slice(0, 12)}</p>
          <button className="button primary" disabled={busy} onClick={() => apply(preview.target!.previewId)}>
            <GitMerge size={14} />确认合入当前分支
          </button>
        </>}
      </>}
      <h3>调用示例</h3>
      <p>在消费特性的 requires 中声明 <code>atomic-capabilities.renderer</code>。</p>
      <pre>{`import { atomicCapabilities, cherryPick } from '../../atomic-capabilities/shared'

const preview = await atomicCapabilities['github.commit'].run(${JSON.stringify({ url: url || capability.example.url, repository }, null, 2)})
// 展示 preview.diff 后，由用户触发
if (preview.target) await cherryPick(preview.target.previewId)`}</pre>
    </>
  )
}
