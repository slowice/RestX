import { defineMainFeature } from '../../../platform/main/define-feature'
import { shell } from 'electron'
import { boardChannel, openMrChannel } from '../shared/api'
import { validMrUrl } from './delivery'
import { snapshot } from './snapshot'

export const relayBoardMainFeature = defineMainFeature({
  id: 'relay-board',
  channels: [boardChannel, openMrChannel],
  register({ ipc }) {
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
