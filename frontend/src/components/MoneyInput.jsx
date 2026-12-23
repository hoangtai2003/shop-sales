import { useLayoutEffect, useRef } from 'react'
import { formatMoney, MAX_PRICE, parseMoney } from '../utils/money.js'

/** Ô tiền: value là chuỗi chữ số, hiện có dấu chấm, hiểu 45k. Con trỏ giữ đúng chỗ khi sửa giữa số. */
export function MoneyInput({ value, onChange, max = MAX_PRICE, inputRef, className = '', ...rest }) {
  const own = useRef(null)
  const ref = inputRef || own
  const digitsAfterCaret = useRef(null)
  const shown = value ? formatMoney(Number(value)) : ''

  useLayoutEffect(() => {
    const input = ref.current
    if (digitsAfterCaret.current === null || document.activeElement !== input) return
    let left = digitsAfterCaret.current
    let caret = shown.length
    while (caret > 0 && left > 0) if (/\d/.test(shown[--caret])) left--
    input.setSelectionRange(caret, caret)
    digitsAfterCaret.current = null
  })

  return (
    <input {...rest} ref={ref} className={`field ${className}`} inputMode="numeric" autoComplete="off" value={shown}
      onChange={(e) => {
        const { value: text, selectionStart } = e.target
        const next = parseMoney(text, max)
        const byK = /k\s*$/i.test(text)
        digitsAfterCaret.current = byK ? 0 : text.slice(selectionStart).replace(/\D/g, '').length
        onChange(next === null ? value : next)
      }} />
  )
}
