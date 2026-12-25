import { matrixResources, runMatrix } from './matrix'
import { isMatrixId } from '../shared/matrix'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getRestxStorageLayout } from '../../../platform/main/storage'
import { atomicCapabilities } from '../shared'
import { dialog } from 'electron'
import { defineMainFeature } from '../../../platform/main/define-feature'
import { requestGitCodePull } from '../../code-review/main/public'
import { channels, type GitCodeInput } from '../shared/api'
import { parseGitCode, parseGitHub } from '../shared/inputs'
import { previewCommit, cherryPick, localRepository } from './github'

async function gitCode(input: GitCodeInput) {
  const root = `/repos/${input.repository}/pulls`
  if (input.action === 'comments') {
    const page = input.page ?? 1
    const response = await requestGitCodePull(`${root}/${input.number}/comments?page=${page}&per_page=100`, 'GET')
    const comments: unknown = await response.json()
    if (!Array.isArray(comments)) throw new Error('无法识别 GitCode 评论列表。')
    return { page, nextPage: comments.length === 100 ? page + 1 : null, comments }
  }
  const labels = { create: '创建 MR', update: '修改 MR', comment: '新增普通评论', editComment: '编辑评论' }
  const label = labels[input.action]
  const { response } = await dialog.showMessageBox({
    type: 'warning', buttons: ['取消', label], defaultId: 0, cancelId: 0,
    message: `确认在 GitCode 上${label}？`, detail: JSON.stringify(input, null, 2)
  })
  if (response !== 1) return { cancelled: true }

  async function write(path: string, method: 'POST' | 'PATCH', body: object) {
    const result = await requestGitCodePull(root + path, method, body)
    const content = await result.text()
    try {
      return { success: true, result: content ? JSON.parse(content) : null }
    } catch {
      throw new Error('GitCode 已接收请求，但返回格式异常。请先核对远端状态。')
    }
  }
  switch (input.action) {
    case 'create':
      return write('', 'POST', { title: input.title, head: input.head, base: input.base, body: input.body })
    case 'update':
      return write('/' + input.number, 'PATCH', { title: input.title, body: input.body })
    case 'comment':
      return write(`/${input.number}/comments`, 'POST', { body: input.body })
    case 'editComment':
      return write('/comments/' + input.commentId, 'PATCH', { body: input.body })
  }
}

export const atomicCapabilitiesMainFeature = defineMainFeature({
  id: 'atomic-capabilities',
  requires: ['code-review.main'],
  channels: Object.values(channels),
  register({ ipc }) {
    ipc.handle(channels.matrix, (_, id, input) => runMatrix(id, input))
    ipc.handle(channels.gitCode, (_, value) => gitCode(parseGitCode(value)))
    ipc.handle(channels.preview, (event, value) => previewCommit(event.sender.id, parseGitHub(value)))
    ipc.handle(channels.cherryPick, (event, id) => cherryPick(event.sender.id, id))
    ipc.handle(channels.resources, async (_, id) => {
      if (typeof id !== 'string' || !Object.hasOwn(atomicCapabilities, id)) throw new Error('能力 ID 无效。')
      if (isMatrixId(id)) return matrixResources(id)
      const config = join(getRestxStorageLayout().config, 'atomic-resources.json')
      try {
        const source = JSON.parse(await readFile(config, 'utf8'))[id] ?? {}
        const fields = atomicCapabilities[id as keyof typeof atomicCapabilities].resources
        return Object.fromEntries(fields.filter(field => !field.readOnly && typeof source[field.key] === 'string')
          .map(field => [field.key, source[field.key]]))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
        throw new Error('无法读取原子能力测试资源，请检查 atomic-resources.json。')
      }
    })
    ipc.handle(channels.localRepository, (_, path) => localRepository(path))
    ipc.handle(channels.mrBranches, async (_, repository, number) => {
      const input = parseGitCode({ action: 'comments', repository, number })
      if (input.action !== 'comments') throw new Error('MR 参数无效。')
      const response = await requestGitCodePull('/repos/' + input.repository + '/pulls/' + input.number, 'GET')
      const mr = await response.json()
      if (typeof mr?.head?.ref !== 'string' || typeof mr?.base?.ref !== 'string') throw new Error('无法识别 MR 分支。')
      return { head: mr.head.ref, base: mr.base.ref }
    })
    ipc.handle(channels.chooseRepository, async () => {
      const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
      return result.canceled ? null : result.filePaths[0] ?? null
    })
  }
})
