import { defineMainFeature } from '../../../platform/main/define-feature'
import { shell } from 'electron'
import { boardChannel, openMrChannel, stageChannel, threadChannel } from '../shared/api'
import { validMrUrl } from './delivery'
import { setStage, snapshot } from './snapshot'

export const relayBoardMainFeature = defineMainFeature({
  id: 'relay-board',
  channels: [boardChannel, openMrChannel, stageChannel, threadChannel],
  register({ ipc }) {
    ipc.handle(threadChannel, async (_event, ...args) => {
      const [id, thread] = args
      if (args.length !== 2 || typeof id !== 'string' || typeof thread !== 'string' ||
          !(await snapshot()).items.some(row => row.id === id && row.threads.some(t => t.id === thread))) {
        throw new Error('本机会话关联无效')
      }
      await shell.openExternal('codex://threads/' + thread)
    })
    ipc.handle(stageChannel, (_event, ...args) => {
      if (args.length !== 2) throw new Error('状态参数无效')
      return setStage(args[0], args[1])
    })
    ipc.handle(openMrChannel, async (_event, url, ...extra) => {
      if (extra.length || !validMrUrl(url)) throw new Error('MR 地址无效')
      await shell.openExternal(url)
    })
    ipc.handle(boardChannel, (_event, ...args) => {
      if (args.length) throw new Error('不接受查询参数')
      return snapshot()
    })
  }
})
