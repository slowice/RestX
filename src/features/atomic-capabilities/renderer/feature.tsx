import { Atom } from 'lucide-react'
import { defineRendererFeature } from '../../../platform/renderer/define-feature'

export const atomicCapabilitiesFeature = defineRendererFeature({
  id: 'atomic-capabilities',
  order: 23,
  navigation: { label: '原子能力', icon: Atom, group: 'primary' },
  route: {
    path: '/atomic-capabilities',
    load: () => import('./AtomicCapabilitiesPage').then(({ AtomicCapabilitiesPage }) => ({ default: AtomicCapabilitiesPage }))
  },
  provides: ['atomic-capabilities.renderer'],
  status: 'stable'
})
