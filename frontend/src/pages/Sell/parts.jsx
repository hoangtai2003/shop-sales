import { formatMoney } from '../../utils/money.js'
import { CATEGORIES } from './order.js'
import { useCustomerSuggestions, useProductSuggestions } from './suggestions.js'

/** Gợi ý sản phẩm; không có gợi ý theo tên thì là nút chọn nhóm hàng (FR-05). labelled thì ghi rõ đây là gợi ý hay nhóm hàng. */
export function ProductChips({ draft, change, onPick, labelled }) {
  const found = useProductSuggestions(draft)
  const byName = !!draft.name.trim() && found.length > 0
  return (
    <div className="choice choice--scroll" role="group" aria-label={byName ? 'Sản phẩm gợi ý' : 'Nhóm hàng'}>
      {labelled && <span className="entry__label">{found.length ? 'Gợi ý' : 'Nhóm hàng'}</span>}
      {found.map((p) => (
        <button key={p.id} type="button" className="chip chip--suggest"
          onClick={() => { change({ name: p.name, price: String(p.sale_price), category: p.category }); onPick?.() }}>
          {p.name} {formatMoney(p.sale_price)}
        </button>
      ))}
      {!byName && CATEGORIES.map((c) => (
        <button key={c} type="button" className="chip" aria-pressed={draft.category === c}
          onClick={() => change({ category: draft.category === c ? '' : c })}>{c}</button>
      ))}
    </div>
  )
}

export function CustomerChips({ customer, onPick, className }) {
  const found = useCustomerSuggestions(customer, true)
  if (!found.length) return null
  return (
    <div className={className} role="group" aria-label="Khách gợi ý">
      {found.map((c) => (
        <button key={c.id} type="button" className="chip chip--suggest" onClick={() => onPick(c.name)}>
          {c.debt ? `${c.name}, đang nợ ${formatMoney(c.debt)}` : c.name}
        </button>
      ))}
    </div>
  )
}

export function SavedNote({ saved, onEdit }) {
  return (
    <div className="saved" role="status">
      <div className="strong">{saved.title}</div>
      <div className="saved__result">{saved.result}</div>
      <button type="button" className="btn btn--soft" onClick={onEdit}>Sửa đơn này</button>
    </div>
  )
}
