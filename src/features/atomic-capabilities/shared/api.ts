import type { MatrixId, MatrixInput, MatrixResult } from './matrix'
import type { Json } from './define'

export type GitCodeInput = { repository: string } & (
  | { action: 'create'; head: string; base: string; title: string; body?: string }
  | { action: 'update'; number: number; title?: string; body?: string }
  | { action: 'comments'; number: number; page?: number }
  | { action: 'comment'; number: number; body: string }
  | { action: 'editComment'; commentId: number; body: string }
)

export type GitHubInput = { url: string; repository?: string }
export type CommitPreview = {
  sha: string
  message: string
  author: string
  diff: string
  target: { repository: string; branch: string; head: string; previewId: string } | null
}

export type AtomicCapabilitiesApi = {
  atomic: {
    matrix(id: MatrixId, input: MatrixInput): Promise<MatrixResult>
    gitCode(input: GitCodeInput): Promise<Json>
    preview(input: GitHubInput): Promise<CommitPreview>
    cherryPick(previewId: string): Promise<{ branch: string; commit: string } | null>
    resources(id: string): Promise<Record<string, string>>
    localRepository(path: string): Promise<{ branch: string; head: string; remote: string; branches: string[] }>
    mrBranches(repository: string, number: number): Promise<{ head: string; base: string }>
    chooseRepository(): Promise<string | null>
  }
}

export const channels = {
  matrix: 'feature:atomic-capabilities:matrix-run',
  localRepository: 'feature:atomic-capabilities:local-repository',
  mrBranches: 'feature:atomic-capabilities:mr-branches',
  resources: 'feature:atomic-capabilities:resources',
  gitCode: 'feature:atomic-capabilities:gitcode-mr',
  preview: 'feature:atomic-capabilities:github-preview',
  cherryPick: 'feature:atomic-capabilities:github-cherry-pick',
  chooseRepository: 'feature:atomic-capabilities:choose-repository'
}
