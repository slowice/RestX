import { definePreloadFeature } from '../../../platform/preload/define-feature'
import { boardChannel, openMrChannel, stageChannel, type RelayBoardApi } from '../shared/api'

export const relayBoardPreloadFeature = definePreloadFeature({
  id: 'relay-board',
  channels: [boardChannel, openMrChannel, stageChannel],
  createApi(invoke): RelayBoardApi {
    return { relayBoard: {
      snapshot: () => invoke(boardChannel),
      setStage: (id, stage) => invoke(stageChannel, id, stage),
      openMr: url => invoke(openMrChannel, url)
    } }
  }
})
