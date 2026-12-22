export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

export type ResourceField = {
  key: string
  label: string
  placeholder?: string
  optional?: boolean
  readOnly?: boolean
}

export type AtomicCapability = {
  resources: readonly ResourceField[]
  name: string
  description: string
  tags: readonly string[]
  example: Json
  run(input: unknown): Promise<Json>
}

export function defineCapability<Input extends Json, Output extends Json>(definition: {
  name: string
  description: string
  tags: readonly string[]
  resources: readonly ResourceField[]
  example: Input
  parse: (input: unknown) => Input
  execute: (input: Input) => Output | Promise<Output>
}) {
  const { parse, execute, ...metadata } = definition
  return {
    ...metadata,
    async run(input: Input) {
      return execute(parse(input))
    }
  }
}
