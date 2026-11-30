import Icon from './Icon'

export function TextField({ label, name, type = 'text', value, onChange, error, required, maxLength, hint }) {
  return (
    <div className={`form-row ${error ? 'has-error' : ''}`}>
      <label htmlFor={`field-${name}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      <input
        id={`field-${name}`}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `error-${name}` : undefined}
      />
      {hint && <small>{hint}</small>}
      {error && <small className="field-error" id={`error-${name}`}><Icon name="warning" /> {error}</small>}
    </div>
  )
}

export function TextAreaField({ label, name, value, onChange, error, required, rows = 5, maxLength }) {
  return (
    <div className={`form-row ${error ? 'has-error' : ''}`}>
      <label htmlFor={`field-${name}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      <textarea
        id={`field-${name}`}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        rows={rows}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `error-${name}` : undefined}
      />
      {error && <small className="field-error" id={`error-${name}`}><Icon name="warning" /> {error}</small>}
    </div>
  )
}

export function SelectField({ label, name, value, onChange, error, required, options, placeholder = 'Select…' }) {
  return (
    <div className={`form-row ${error ? 'has-error' : ''}`}>
      <label htmlFor={`field-${name}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      <select
        id={`field-${name}`}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `error-${name}` : undefined}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {error && <small className="field-error" id={`error-${name}`}><Icon name="warning" /> {error}</small>}
    </div>
  )
}

export function CheckboxField({ label, name, checked, onChange, error }) {
  return (
    <div className={`form-row form-row--check ${error ? 'has-error' : ''}`}>
      <label htmlFor={`field-${name}`}>
        <input id={`field-${name}`} name={name} type="checkbox" checked={checked} onChange={onChange} />
        <span>{label}<span aria-hidden="true"> *</span></span>
      </label>
      {error && <small className="field-error"><Icon name="warning" /> {error}</small>}
    </div>
  )
}

export function Honeypot({ value, onChange }) {
  return (
    <div className="honeypot" aria-hidden="true">
      <label htmlFor="field-website">Website</label>
      <input id="field-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={onChange} />
    </div>
  )
}
