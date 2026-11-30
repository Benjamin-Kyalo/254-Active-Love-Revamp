import Icon from '../components/Icon'
import { humanLabel, studioFieldIcon, toInputValue } from './studioHelpers'

const INPUT_TYPES = {
  text: 'text',
  password: 'password',
  email: 'email',
  url: 'url',
  number: 'number',
  date: 'date',
  datetime: 'datetime-local',
}

export default function StudioField({
  field,
  value,
  onChange,
  error,
  choices = [],
  loadingOptions = false,
  disabled = false,
  idPrefix = 'studio-field',
}) {
  const name = field?.name ?? ''
  const type = String(field?.type ?? 'text').toLowerCase()
  const label = field?.label ?? humanLabel(name)
  const fieldIcon = studioFieldIcon(field)
  const inputId = `${idPrefix}-${name}`
  const errorId = error ? `${inputId}-error` : undefined
  const hintId = field?.help_text ? `${inputId}-hint` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined
  const common = {
    id: inputId,
    name,
    disabled,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
  }
  if (field?.autoComplete) common.autoComplete = field.autoComplete
  const errorText = Array.isArray(error) ? error[0] : error

  let control

  if (type === 'boolean') {
    control = (
      <label className="studio-field__check" htmlFor={inputId}>
        <input
          {...common}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(name, event.target.checked)}
        />
        <span>
          {fieldIcon && <Icon name={fieldIcon} className="studio-field__label-icon" />}
          {label}{field?.required && <span aria-hidden="true"> *</span>}
        </span>
      </label>
    )
  } else if (type === 'textarea') {
    control = (
      <textarea
        {...common}
        rows={4}
        value={value ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      />
    )
  } else if (type === 'select' || type === 'relation') {
    control = (
      <select
        {...common}
        value={value ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      >
        <option value="">{loadingOptions ? 'Loading options…' : `Select ${label.toLowerCase()}…`}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>{choice.label}</option>
        ))}
      </select>
    )
  } else if (type === 'file') {
    control = (
      <div className="studio-field__file">
        <input
          {...common}
          type="file"
          onChange={(event) => onChange(name, event.target.files?.[0] ?? null)}
        />
        {typeof value === 'string' && value && (
          <a className="studio-field__current-file" href={value} target="_blank" rel="noreferrer">
            Current file
          </a>
        )}
      </div>
    )
  } else if (field?.widget === 'color') {
    const hex = toInputValue('color', value)
    control = (
      <div className="studio-field__color">
        <input
          type="color"
          aria-label={`${label} colour picker`}
          disabled={disabled}
          value={hex || '#000000'}
          onChange={(event) => onChange(name, event.target.value)}
        />
        <input
          {...common}
          type="text"
          placeholder="#213f36"
          value={value ?? ''}
          onChange={(event) => onChange(name, event.target.value)}
        />
      </div>
    )
  } else {
    control = (
      <input
        {...common}
        type={INPUT_TYPES[type] ?? 'text'}
        step={type === 'number' ? 'any' : undefined}
        value={toInputValue(type, value)}
        onChange={(event) => onChange(name, event.target.value)}
      />
    )
  }

  return (
    <div className={`studio-field${error ? ' studio-field--error' : ''}`}>
      {type !== 'boolean' && (
        <label className="studio-field__label" htmlFor={inputId}>
          {fieldIcon && <Icon name={fieldIcon} className="studio-field__label-icon" />}
          {label}{field?.required && <span aria-hidden="true"> *</span>}
        </label>
      )}
      {control}
      {field?.help_text && <small className="studio-field__hint" id={hintId}>{field.help_text}</small>}
      {errorText && <small className="studio-field__error" id={errorId}>{errorText}</small>}
    </div>
  )
}
