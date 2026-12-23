/**
 * Biểu đồ cột bằng SVG. bars: [{ key, label, value, part, top }]; part là phần nằm trong cột (lãi), top là chữ trên cột.
 * Đo bằng phần trăm nên tự giãn theo bề ngang mà chữ không méo.
 */
export function BarChart({ bars, height, gap = 0.2, description }) {
  const labelSpace = 24
  const topSpace = bars.some((b) => b.top) ? 22 : 2
  const base = height - labelSpace
  const max = Math.max(1, ...bars.map((b) => b.value))
  const step = 100 / bars.length
  const scale = (v) => (Math.max(0, v) / max) * (base - topSpace)
  return (
    <svg className="chart" width="100%" height={height} role="img" aria-label={description}>
      {bars.map((b, i) => {
        const x = `${(i + gap / 2) * step}%`
        const width = `${(1 - gap) * step}%`
        const middle = `${(i + 0.5) * step}%`
        const h = scale(b.value)
        return (
          <g key={b.key}>
            {/* Khung cắt ở đường đáy, để chỉ bo hai góc trên */}
            {h > 0 && <svg x={x} y={base - h} width={width} height={h}>
              <rect className="chart__bar" width="100%" height={h + 6} rx="4" />
              {b.part > 0 && <rect className="chart__part" y={h - scale(b.part)} width="100%" height={scale(b.part)} />}
            </svg>}
            {b.top && <text className="chart__top" x={middle} y={base - h - 6}>{b.top}</text>}
            <text className="chart__label" x={middle} y={height - 5}>{b.label}</text>
          </g>
        )
      })}
      <line className="chart__base" x1="0" x2="100%" y1={base} y2={base} />
    </svg>
  )
}
