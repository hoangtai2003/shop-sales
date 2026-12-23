export const MAX_PRICE = 99_999_999 // SRS 4.8
export const MAX_AMOUNT = 99_999_999_999 // tiền khách đưa, thu nợ: có thể lớn hơn một đơn giá

/** 1547000 → 1.547.000; số âm dùng dấu trừ thật. */
export function formatMoney(n) {
  const text = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return n < 0 ? `−${text}` : text
}

/** Chữ trong ô tiền → chuỗi chữ số. "45k" → "45000". Vượt giới hạn thì trả về null để ô giữ số cũ. */
export function parseMoney(text, max = MAX_PRICE) {
  let digits = text.replace(/\D/g, '').replace(/^0+/, '')
  if (digits && /k\s*$/i.test(text)) digits += '000'
  return Number(digits) > max ? null : digits
}
