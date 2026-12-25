import { definePreloadFeature } from '../../../platform/preload/define-feature'
import { channels, type AtomicCapabilitiesApi } from '../shared/api'

export const atomicCapabilitiesPreloadFeature = definePreloadFeature({
  id: 'atomic-capabilities',
  channels: Object.values(channels),
  createApi(invoke): AtomicCapabilitiesApi {
    return { atomic: {
      matrix: (id, input) => invoke(channels.matrix, id, input),
      gitCode: input => invoke(channels.gitCode, input),
      preview: input => invoke(channels.preview, input),
      cherryPick: id => invoke(channels.cherryPick, id),
      resources: id => invoke(channels.resources, id),
      localRepository: path => invoke(channels.localRepository, path),
      mrBranches: (repository, number) => invoke(channels.mrBranches, repository, number),
      chooseRepository: () => invoke(channels.chooseRepository)
    } }
  }
})
