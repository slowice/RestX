import { definePreloadFeature } from '../../../platform/preload/define-feature'
import { boardChannel, openMrChannel, type RelayBoardApi } from '../shared/api'

export const relayBoardPreloadFeature = definePreloadFeature({
  id: 'relay-board',
  channels: [boardChannel, openMrChannel],
  createApi(invoke): RelayBoardApi {
    return { relayBoard: {
      snapshot: () => invoke(boardChannel),
      openMr: url => invoke(openMrChannel, url)
    } }
  }
})
