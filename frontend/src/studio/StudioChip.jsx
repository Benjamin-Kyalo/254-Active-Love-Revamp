import Icon from '../components/Icon'
import { chipTone, displayValue } from './studioHelpers'

export default function StudioChip({ value, label, tone, title, icon }) {
  const text = label !== undefined && label !== null ? label : displayValue(value)
  const resolvedTone = tone ?? chipTone(value)
  return (
    <span className={`studio-chip studio-chip--${resolvedTone}`} title={title}>
      {icon && <Icon name={icon} />}
      {text}
    </span>
  )
}
