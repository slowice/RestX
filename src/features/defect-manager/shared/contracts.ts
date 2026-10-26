export type DefectAttachment = { id: string; name: string }
export type DefectDts = { number: string; url: string }
export type DefectRecord = {
  id: string
  phenomenon: string
  characteristics: string
  type: string
  dtsEntries: DefectDts[]
  dtsNumber: string
  dtsUrl: string
  screenshots: DefectAttachment[]
  analysis: DefectAttachment | null
  createdAt: string
  updatedAt: string
}

export type AttachmentInput = { id: string; name: string } | { name: string; data: string }
export type DefectInput = Omit<DefectRecord, 'id' | 'createdAt' | 'updatedAt' | 'screenshots' | 'analysis' | 'type' | 'dtsEntries'> & {
  id?: string
  type?: string
  dtsEntries?: DefectDts[]
  screenshots: AttachmentInput[]
  analysis: AttachmentInput | null
}
export const MAX_SCREENSHOTS = 20
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_ANALYSIS_BYTES = 5 * 1024 * 1024
