export type ChangeGroup = 'staged' | 'unstaged' | 'untracked' | 'conflict'
export type ChangedFile = { path: string; group: ChangeGroup; status: string }

export type CmdWorktree = {
  path: string
  branch: string
  changes: ChangedFile[]
  error?: string
}

export interface CmdWorkbenchApi {
  cmdWorkbench: {
    windows: boolean
    chooseDirectory(): Promise<string | null>
    list(repository: string): Promise<CmdWorktree[]>
    diff(worktree: string, file: string, group: ChangeGroup): Promise<string>
    open(directory: string, title: string): Promise<void>
  }
}
