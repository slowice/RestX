import { relayBoardMainFeature } from '../../features/relay-board/main/register'
import { atomicCapabilitiesMainFeature } from '../../features/atomic-capabilities/main/register'
import { cmdWorkbenchMainFeature } from '../../features/cmd-workbench/main/register'
import { defectManagerMainFeature } from '../../features/defect-manager/main/register'
import { aiInspectorMainFeature } from '../../features/ai-inspector/main/register'
import { codeReviewMainFeature } from '../../features/code-review/main/register'
import { mailTemplateMainFeature } from '../../features/mail-template/main/register'
import { knowledgeMapMainFeature } from '../../features/knowledge-map/main/register'
import { frequentSkillsMainFeature } from '../../features/frequent-skills/main/register'
import { homeMainFeature } from '../../features/home/main/register'
import { validateFeatureDefinitions, validateUniqueChannels } from '../shared/feature-validation'
import type { MainFeature } from './define-feature'
import type { IpcHandlerRegistry } from './ipc'

const registeredFeatures = [relayBoardMainFeature, atomicCapabilitiesMainFeature, cmdWorkbenchMainFeature, defectManagerMainFeature, homeMainFeature, aiInspectorMainFeature, codeReviewMainFeature, knowledgeMapMainFeature, mailTemplateMainFeature, frequentSkillsMainFeature] satisfies readonly MainFeature[]

export const mainFeatures = validateFeatureDefinitions(registeredFeatures)

validateUniqueChannels(mainFeatures)

export async function registerMainFeatures(registry: IpcHandlerRegistry): Promise<void> {
  for (const feature of mainFeatures) {
    await feature.register({ ipc: registry.forFeature(feature.id, feature.channels) })
  }
}
