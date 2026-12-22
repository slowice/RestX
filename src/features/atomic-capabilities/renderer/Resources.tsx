import type { ReactNode } from 'react'
import { Database } from 'lucide-react'
import type { ResourceField } from '../shared/define'

export type ResourceValues = Record<string, string>

export function Resources({ fields, values, change, disabled, options, actions, children }: {
  options?: Record<string, string[]>
  fields: readonly ResourceField[]
  values: ResourceValues
  change: (key: string, value: string) => void
  disabled: boolean
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <fieldset className="atomic-resources" disabled={disabled}>
      <legend><Database size={15} />测试资源</legend>
      {actions}
      <div className="atomic-grid">
        {fields.map(field => (
          <label key={field.key} className="atomic-field" data-resource={field.key}>
            {field.label}{field.optional && '（可选）'}
            {field.readOnly
              ? <output>{values[field.key] || field.placeholder || '待选择'}</output>
              : <input list={options?.[field.key] ? "atomic-" + field.key : undefined} value={values[field.key] ?? ''} placeholder={field.placeholder}
                  onChange={event => change(field.key, event.target.value)} />}
            {options?.[field.key] && <datalist id={'atomic-' + field.key}>
              {options[field.key].map(option => <option key={option} value={option} />)}
            </datalist>}
          </label>
        ))}
      </div>
      {!fields.length && <p>无需额外资源</p>}
      {children}
    </fieldset>
  )
}
