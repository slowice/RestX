import { definePreloadFeature } from '../../../platform/preload/define-feature'
import type { CmdWorkbenchApi } from '../shared/api'
import { cmdWorkbenchChannels as channels } from '../shared/channels'

export const cmdWorkbenchPreloadFeature = definePreloadFeature({
  id: 'cmd-workbench',
  channels: Object.values(channels),
  createApi(invoke): CmdWorkbenchApi {
    return { cmdWorkbench: {
      windows: process.platform === 'win32',
      chooseDirectory: () => invoke(channels.chooseDirectory),
      list: (repository) => invoke(channels.list, repository),
      diff: (worktree, file, group) => invoke(channels.diff, worktree, file, group),
      open: (directory, title) => invoke(channels.open, directory, title)
    } }
  }
})
