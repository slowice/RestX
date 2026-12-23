import { Waypoints } from 'lucide-react'
import { defineRendererFeature } from '../../../platform/renderer/define-feature'

export const relayBoardFeature = defineRendererFeature({
  id: 'relay-board',
  order: 27,
  navigation: { label: '黄蓝协作', icon: Waypoints, group: 'primary' },
  route: { path: '/relay-board', load: () => import('./RelayBoard') },
  status: 'stable'
})
