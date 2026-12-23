import { BackspaceIcon } from './Icons.jsx'

const DIGITS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '000']

/** Bàn phím số cho điện thoại (FR-09). onKey nhận chữ số, 'back' hoặc 'clear'. Có onAdd thì có phím Thêm, không thì có phím Xóa hết. */
export function NumberPad({ onKey, onAdd }) {
  return (
    <div className="pad">
      {DIGITS.map((d) => (
        <button key={d} type="button" className="pad__key" onClick={() => onKey(d)}>{d}</button>
      ))}
      <button type="button" className="pad__key pad__back" aria-label="Xóa số cuối" onClick={() => onKey('back')}><BackspaceIcon /></button>
      {onAdd ? <button type="button" className="pad__key pad__add" onClick={onAdd}>Thêm</button>
        : <button type="button" className="pad__key pad__clear" onClick={() => onKey('clear')}>Xóa hết</button>}
    </div>
  )
}

/** Áp một phím vào chuỗi chữ số; vượt giới hạn thì giữ nguyên. */
export function pressKey(digits, key, max) {
  if (key === 'clear') return ''
  if (key === 'back') return digits.slice(0, -1)
  const next = (digits + key).replace(/^0+/, '')
  return Number(next) > max ? digits : next
}
