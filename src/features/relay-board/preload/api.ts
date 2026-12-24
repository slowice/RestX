import { definePreloadFeature } from '../../../platform/preload/define-feature'
import { boardChannel, openMrChannel, stageChannel, threadChannel, type RelayBoardApi } from '../shared/api'

export const relayBoardPreloadFeature = definePreloadFeature({
  id: 'relay-board',
  channels: [boardChannel, openMrChannel, stageChannel, threadChannel],
  createApi(invoke): RelayBoardApi {
    return { relayBoard: {
      snapshot: () => invoke(boardChannel),
      setStage: (id, stage) => invoke(stageChannel, id, stage),
      openThread: (id, thread) => invoke(threadChannel, id, thread),
      openMr: url => invoke(openMrChannel, url)
    } }
  }
})
