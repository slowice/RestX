import { dialog } from 'electron'
import { execFile } from 'node:child_process'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { isAbsolute, join, delimiter } from 'node:path'
import { getRestxStorageLayout } from '../../../platform/main/storage'
import { isMatrixId, matrixNames, parseMatrix, type MatrixId, type MatrixResult } from '../shared/matrix'

type Client = { endpoint: string; browser: string; identity: string }
let client: Client | undefined
let running = false

// Executable paths come only from the local configuration, never from IPC input.
async function settings(id: MatrixId) {
  const { config, logs } = getRestxStorageLayout()
  const file = join(config, 'atomic-resources.json')
  let data
  try {
    data = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw new Error(`请在 ${file} 中配置 matrix.start 的测试脚本仓库和客户端。`)
  }
  const values = { ...data['matrix.start'], ...data[id] }
  function path(key: string): string {
    const value = values[key]
    if (!value) return ''
    if (typeof value !== 'string' || !isAbsolute(value) || /[\0\r\n]/.test(value)) throw new Error(`请检查 ${key} 的绝对路径。`)
    return value
  }
  return {
    project: path('project'), exe: path('exe'), app: path('app'), profile: path('profile'),
    node: path('node'), modules: path('modules'), credentials: path('credentials'),
    reports: join(logs, 'atomic-capabilities', id), file
  }
}

type Settings = Awaited<ReturnType<typeof settings>>

export async function matrixResources(id: MatrixId) {
  const config = await settings(id)
  return {
    project: config.project || '未配置', exe: config.exe || '未配置', app: config.app || '安装版',
    employees: id === 'matrix.start' ? '豆包' : '豆包、通用软件攻城狮',
    workflow: '三阶段问候卡验收 · 需求澄清 → 设计 → 验收',
    reports: config.reports, config: config.file,
    login: config.credentials ? '本机凭据文件' : '已有登录态或手动登录'
  }
}

async function browserId(endpoint: string) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) return ''
  try {
    const res = await fetch(endpoint + '/json/version', { redirect: 'error', signal: AbortSignal.timeout(2000) })
    const data = await res.json() as { webSocketDebuggerUrl?: string }
    const address = data.webSocketDebuggerUrl
    return address?.startsWith(endpoint.replace('http:', 'ws:') + '/devtools/browser/') ? address : ''
  } catch { return '' }
}

async function requireFile(file: string, label: string) {
  if (!file || !(await stat(file).catch(() => null))?.isFile()) throw new Error(`未找到${label}，请检查测试资源配置。`)
}

async function prepare(c: Settings, id: MatrixId) {
  if (!c.project) throw new Error('请配置 Matrix 测试脚本仓库。')
  await requireFile(c.exe, '客户端')
  if (c.app) await requireFile(join(c.app, 'package.json'), '开发版应用清单')
  if (c.node) await requireFile(c.node, 'Node.js')
  if (c.credentials) await requireFile(c.credentials, '凭据文件')
  const scripts = join(c.project, 'scripts')
  await requireFile(join(scripts, 'start-client-session.cjs'), '客户端启动脚本')
  if (id !== 'matrix.start') {
    await requireFile(join(scripts, id === 'matrix.hello' ? 'test-client-conversations.cjs' : 'test-client-sdd.cjs'), '场景脚本')
  }
  if (id === 'matrix.sdd') await requireFile(join(scripts, 'fixtures/sdd-three-stage/workflow.yaml'), '三阶段工作流')
  const modules = [join(c.project, 'node_modules'), c.modules, c.app && join(c.app, 'node_modules')].filter(Boolean)
  const available = await Promise.all(modules.map(dir => stat(join(dir, 'playwright/package.json')).catch(() => null)))
  if (!available.some(file => file?.isFile())) throw new Error('未找到 Playwright，请在脚本仓库安装依赖或配置 modules。')
  return modules.join(delimiter)
}

function execute(c: Settings, directory: string, modules: string, script: string, args: string[], timeout: number) {
  const env = { ...process.env, NODE_PATH: modules, NODE_ENV: 'production', MATRIX_SESSION_LOG_DIR: directory }
  for (const name of ['ELECTRON_RUN_AS_NODE', 'ELECTRON_RENDERER_URL', 'VITE_DEV_SERVER_URL', 'NODE_OPTIONS']) {
    Reflect.deleteProperty(env, name)
  }
  return new Promise<{ ok: boolean; stdout: string; reason: string }>(resolve => {
    execFile(c.node || 'node', [join(c.project, 'scripts', script), ...args], {
      cwd: c.project, env, timeout, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'utf8'
    }, (error, stdout, stderr) => {
      // Scripts may print session IDs, local paths or account details. Expose only classified failures.
      const code = /reason: ['"]([A-Z0-9_-]{2,64})['"]/.exec(stderr)?.[1]
      const reason = error?.killed ? '等待脚本超时' : error?.code === 'ENOENT' ? '找不到 Node.js' : code || '请检查本次运行日志'
      resolve({ ok: !error, stdout, reason })
    })
  })
}

function launchArgs(c: Settings) {
  const args = ['--exe', c.exe]
  for (const key of ['profile', 'app', 'credentials'] as const) if (c[key]) args.push('--' + key, c[key])
  return args
}

async function launch(c: Settings, directory: string, modules: string, identity: string) {
  const result = await execute(c, directory, modules, 'start-client-session.cjs', [...launchArgs(c), '--employee', '豆包'], 900000)
  if (!result.ok) throw new Error('启动失败，' + result.reason)
  const last = result.stdout.trim().split(/\r?\n/).at(-1)
  const info = JSON.parse(last || '{}')
  if (info.employee !== '豆包' || !info.session || typeof info.endpoint !== 'string') throw new Error('未确认豆包会话。')
  const browser = await browserId(info.endpoint)
  if (!browser) throw new Error('未确认启动客户端的调试连接。')
  client = { endpoint: info.endpoint, browser, identity }
}

async function scenarioReport(directory: string, id: MatrixId) {
  const entries = await readdir(directory, { withFileTypes: true })
  const runs = entries.filter(entry => entry.isDirectory())
  if (runs.length !== 1) return null
  const folder = join(directory, runs[0].name)
  const report = await readFile(join(folder, 'report.md'), 'utf8').catch(() => '')
  const employees = ['豆包', '通用软件攻城狮']
  const rows = report.split(/\r?\n/)
  const passed = employees.every(name => rows.some(row => row.startsWith('| ' + name + ' | 通过 |')))
  if (passed && id === 'matrix.sdd') {
    for (const employee of employees) {
      for (const file of ['01-brief.md', '02-design.md', '03-check.md']) {
        const artifact = await readFile(join(folder, employee, file), 'utf8').catch(() => '')
        if (!artifact.trim()) return { report, folder, passed: false }
      }
    }
  }
  return { report, folder, passed }
}

export async function runMatrix(id: unknown, value: unknown): Promise<MatrixResult> {
  if (!isMatrixId(id)) throw new Error('不支持的 Matrix 操作。')
  const input = parseMatrix(id, value)
  if (running) throw new Error('已有 Matrix 操作进行中，请等待完成。')
  running = true
  let directory = ''
  try {
    const c = await settings(id)
    const modules = await prepare(c, id)
    const identity = JSON.stringify([c.project, c.exe, c.app, c.profile])
    const reuse = input.mode === 'reuse'
    if (!reuse && id !== 'matrix.start') await requireFile(join(c.project, 'scripts/run-client-tests.cjs'), '组合入口')
    const action = id === 'matrix.start' ? '创建豆包会话' : id === 'matrix.hello'
      ? '向两位数字员工分别发送一次「你好」' : '安装或复用问候卡工作流，向两位数字员工发送任务并生成文件'
    const { response } = await dialog.showMessageBox({
      type: 'question', message: '确认运行「' + matrixNames[id] + '」？',
      detail: [reuse ? '复用上次启动的客户端' : '启动客户端，请先退出同配置的旧实例', action, c.exe, c.app, c.project,
        c.credentials && !reuse ? '登录时会使用本机配置的凭据文件' : ''].filter(Boolean).join('\n'),
      buttons: ['取消', '执行'], defaultId: 0, cancelId: 0
    })
    if (response !== 1) return { status: '已取消', message: '未执行', directory, report: '' }
    directory = join(c.reports, randomUUID())
    await mkdir(directory, { recursive: true })
    if (id === 'matrix.start') {
      await launch(c, directory, modules, identity)
      const message = '已确认豆包新会话及可用输入框，可在其他能力中选择复用。'
      await writeFile(join(directory, 'report.md'), '# Matrix 启动\n\n' + message + '\n')
      return { status: '通过', message, directory, report: '' }
    }
    const hello = id === 'matrix.hello'
    const seconds = input.timeoutSeconds!
    const args = ['--report-dir', directory, hello ? '--reply-timeout' : '--stage-timeout', String(seconds)]
    let script = 'run-client-tests.cjs'
    if (reuse) {
      if (!client || client.identity !== identity || await browserId(client.endpoint) !== client.browser) {
        throw new Error('无法确认上次客户端的身份，请先使用相同资源重新启动。')
      }
      script = hello ? 'test-client-conversations.cjs' : 'test-client-sdd.cjs'
      args.push('--endpoint', client.endpoint)
    } else {
      // The combined CLI installs the SDD fixture before launching and reuses the initial empty session.
      args.push('--scenario', hello ? 'hello' : 'sdd', ...launchArgs(c))
    }
    const result = await execute(c, directory, modules, script, args, (1500 + seconds * (hello ? 2 : 6)) * 1000)
    const summary = await scenarioReport(directory, id)
    const passed = result.ok && summary?.passed
    return {
      status: passed ? '通过' : '失败',
      message: passed ? '两位数字员工均通过' : result.ok ? '缺少完整报告或产物' : result.reason,
      directory: summary?.folder ?? directory, report: summary?.report ?? ''
    }
  } catch (error) {
    if (!directory) throw error
    const message = error instanceof Error && /^(启动失败|未确认|无法确认)/.test(error.message) ? error.message : '执行异常，请检查资源和本次日志。'
    return { status: '失败', message, directory, report: '' }
  } finally {
    running = false
  }
}
