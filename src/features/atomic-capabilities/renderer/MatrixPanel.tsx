import { useState } from 'react'
import { Play } from 'lucide-react'
import { atomicCapabilities } from '../shared'
import type { MatrixId, MatrixInput, MatrixResult } from '../shared/matrix'
import { Resources, type ResourceValues } from './Resources'

export function MatrixPanel({ id, defaults }: { id: MatrixId; defaults: ResourceValues }) {
  const item = atomicCapabilities[id]
  const start = id === 'matrix.start'
  const [reuse, setReuse] = useState(false)
  const [seconds, setSeconds] = useState(String(item.example.timeoutSeconds ?? ''))
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<MatrixResult>()
  const [error, setError] = useState('')
  const input: MatrixInput = start ? {} : { mode: reuse ? 'reuse' : 'launch', timeoutSeconds: Number(seconds) }

  async function execute() {
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      setResult(await item.run(input))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法执行，请检查测试资源。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="atomic-matrix">
      <Resources fields={item.resources} values={defaults} disabled={busy} change={() => {}}>
        <p>修改本机配置后重新打开能力即可加载。只使用可信的脚本仓库和客户端。</p>
      </Resources>
      {!start && <div className="atomic-grid">
        <label className="atomic-field">客户端
          <select disabled={busy} value={reuse ? 'reuse' : 'launch'} onChange={event => setReuse(event.target.value === 'reuse')}>
            <option value="launch">启动后执行</option>
            <option value="reuse">复用「Matrix 项目启动」的客户端</option>
          </select>
        </label>
        <label className="atomic-field">{id === 'matrix.hello' ? '每人回复' : '每个阶段'}等待上限（秒）
          <input type="number" min="1" max="3600" disabled={busy} value={seconds}
            onChange={event => setSeconds(event.target.value)} />
        </label>
      </div>}
      <p>{reuse ? '在已登录的客户端新建测试会话。' : '请先退出同一配置的客户端。出现登录页时请在 60 秒内完成登录。'}</p>
      <button className="button primary" disabled={busy} onClick={execute}>
        <Play size={14} />{busy ? '执行中…' : start ? '启动 Matrix' : '执行验证'}
      </button>
      {busy && <p role="status">正在等待客户端和运行报告，请保持当前页面打开。</p>}
      {error && <p role="alert">{error}</p>}
      {result && <div role={result.status === '失败' ? 'alert' : 'status'}>
        <h3>{result.status} · {result.message}</h3>
        {result.directory && <p>本次运行目录　<code>{result.directory}</code></p>}
        {result.report && <pre>{result.report}</pre>}
      </div>}
      <h3>调用示例</h3>
      <p>在消费特性的 requires 中声明 <code>atomic-capabilities.renderer</code>。</p>
      <pre>{`import { atomicCapabilities } from '../../atomic-capabilities/shared'

const result = await atomicCapabilities['${id}'].run(${JSON.stringify(input, null, 2)})`}</pre>
    </div>
  )
}
