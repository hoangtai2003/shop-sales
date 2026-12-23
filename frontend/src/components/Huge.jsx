import { formatMoney } from '../utils/money.js'

/** Số tiền chính của tờ hóa đơn, nằm cùng dòng với nhãn. Số càng dài thì chữ càng nhỏ lại, để không gãy dòng hay tràn khung. */
export function Huge({ value, largest = 36, className = '' }) {
  const text = formatMoney(value)
  return <span className={`huge ${className}`} style={{ '--length': text.length, '--largest': `${largest}px` }}>{text}</span>
}
