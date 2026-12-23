const DIGITS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '000']

/** Bàn phím số cho điện thoại (FR-09). onKey nhận chữ số, 'back' hoặc 'switch'. Có onAdd thì thêm phím × và Thêm. */
export function NumberPad({ onKey, onAdd, switched }) {
  return (
    <div className={`pad ${onAdd ? 'pad--sell' : ''}`}>
      {DIGITS.map((d) => (
        <button key={d} type="button" className="pad__key" onClick={() => onKey(d)}>{d}</button>
      ))}
      <button type="button" className="pad__key pad__back" aria-label="Xóa số cuối" onClick={() => onKey('back')}>Xóa</button>
      {onAdd && <>
        <button type="button" className="pad__key pad__switch" aria-label="Chuyển giữa số lượng và giá" aria-pressed={switched}
          onClick={() => onKey('switch')}>×</button>
        <button type="button" className="pad__key pad__add" onClick={onAdd}>Thêm</button>
      </>}
    </div>
  )
}

/** Áp một phím vào chuỗi chữ số; vượt giới hạn thì giữ nguyên. */
export function pressKey(digits, key, max) {
  if (key === 'back') return digits.slice(0, -1)
  const next = (digits + key).replace(/^0+/, '')
  return Number(next) > max ? digits : next
}
