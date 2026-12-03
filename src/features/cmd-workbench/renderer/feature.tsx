import { SquareTerminal } from 'lucide-react'
import { defineRendererFeature } from '../../../platform/renderer/define-feature'

export const cmdWorkbenchFeature = defineRendererFeature({
  id: 'cmd-workbench',
  order: 26,
  navigation: { label: 'CMD 工作台', icon: SquareTerminal, group: 'primary' },
  route: { path: '/cmd-workbench', load: () => import('./CmdWorkbenchPage') },
  status: 'stable'
})
