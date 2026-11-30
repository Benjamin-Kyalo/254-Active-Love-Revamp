import Icon from './Icon'

export default function FilterBar({ search, onSearch, selects = [], placeholder = 'Search…' }) {
  return (
    <div className="filter-bar">
      <label className="filter-bar__search">
        <span className="filter-bar__icon"><Icon name="search" /></span>
        <span className="sr-only">Search</span>
        <input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder={placeholder} />
      </label>
      {selects.map((select) => (
        <label key={select.name} className="filter-bar__select">
          <span className="filter-bar__icon"><Icon name="filter" /></span>
          <span className="sr-only">{select.label}</span>
          <select value={select.value} onChange={(event) => select.onChange(event.target.value)}>
            <option value="">{select.label}: all</option>
            {select.options.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  )
}
