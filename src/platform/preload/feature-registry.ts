import { relayBoardPreloadFeature } from '../../features/relay-board/preload/api'
import { atomicCapabilitiesPreloadFeature } from '../../features/atomic-capabilities/preload/api'
import { cmdWorkbenchPreloadFeature } from '../../features/cmd-workbench/preload/api'
import { defectManagerPreloadFeature } from '../../features/defect-manager/preload/api'
import { aiInspectorPreloadFeature } from '../../features/ai-inspector/preload/api'
import { codeReviewPreloadFeature } from '../../features/code-review/preload/api'
import { mailTemplatePreloadFeature } from '../../features/mail-template/preload/api'
import { knowledgeMapPreloadFeature } from '../../features/knowledge-map/preload/api'
import { frequentSkillsPreloadFeature } from '../../features/frequent-skills/preload/api'
import { homePreloadFeature } from '../../features/home/preload/api'
import { validateFeatureDefinitions, validateUniqueChannels } from '../shared/feature-validation'
import type { PreloadFeature, PreloadInvoke } from './define-feature'

const registeredFeatures = [relayBoardPreloadFeature, atomicCapabilitiesPreloadFeature, cmdWorkbenchPreloadFeature, defectManagerPreloadFeature, homePreloadFeature, aiInspectorPreloadFeature, codeReviewPreloadFeature, knowledgeMapPreloadFeature, mailTemplatePreloadFeature, frequentSkillsPreloadFeature] satisfies readonly PreloadFeature[]

export const preloadFeatures = validateFeatureDefinitions(registeredFeatures)

validateUniqueChannels(preloadFeatures)

export function createFeatureApiContributions(invoke: PreloadInvoke): object[] {
  return preloadFeatures.map((feature) => feature.createApi(invoke))
}
