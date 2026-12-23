/** Nhóm nút chọn một. options: [{ value, label }]. tone 'soft' dùng trên nền trắng. */
export function Choice({ label, options, value, onChange, tone = '', className = '' }) {
  return (
    <div role="group" aria-label={label} className={`choice ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" className={`chip ${tone && `chip--${tone}`}`} aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}
