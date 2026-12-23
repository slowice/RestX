import type { RelayBoardApi } from './features/relay-board/shared/api'
import type { AtomicCapabilitiesApi } from './features/atomic-capabilities/shared/api'
import type { CmdWorkbenchApi } from './features/cmd-workbench/shared/api'
import type { DefectManagerApi } from './features/defect-manager/shared/api'
import type { AiInspectorApi } from './features/ai-inspector/shared/api'
import type { CodeReviewApi } from './features/code-review/shared/api'
import type { MailTemplateApi } from './features/mail-template/shared/api'
import type { KnowledgeMapApi } from './features/knowledge-map/shared/api'
import type { FrequentSkillsApi } from './features/frequent-skills/shared/api'
import type { HomeApi } from './features/home/shared/api'
import type { PlatformApi } from './platform/shared/platform-api'

export type RestXApi = RelayBoardApi & AtomicCapabilitiesApi & CmdWorkbenchApi & DefectManagerApi & PlatformApi & HomeApi & AiInspectorApi & CodeReviewApi & KnowledgeMapApi & MailTemplateApi & FrequentSkillsApi
