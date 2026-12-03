import { dialog } from 'electron'
import { defineMainFeature } from '../../../platform/main/define-feature'
import { cmdWorkbenchChannels as channels } from '../shared/channels'
import { openCmd, listWorktrees, readDiff } from './workbench'

export const cmdWorkbenchMainFeature = defineMainFeature({
  id: 'cmd-workbench',
  channels: Object.values(channels),
  register({ ipc }) {
    ipc.handle(channels.chooseDirectory, async () => {
      const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
      return result.canceled ? null : result.filePaths[0] ?? null
    })
    ipc.handle(channels.list, (_event, repository) => listWorktrees(repository))
    ipc.handle(channels.diff, (_event, worktree, file, group) => readDiff(worktree, file, group))
    ipc.handle(channels.open, (_event, directory, title) => openCmd(directory, title))
  }
})
