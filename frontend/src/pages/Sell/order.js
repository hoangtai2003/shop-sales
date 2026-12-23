// Tính toán của màn Bán hàng, tách khỏi giao diện để kiểm thử được
import { formatMoney } from '../../utils/money.js'
import { clean, nameKey } from '../../utils/text.js'

export const CATEGORIES = ['Bát đĩa', 'Nồi xoong', 'Cốc chén', 'Đồ nhựa', 'Khác']
export const METHODS = [
  { value: 'cash', label: 'Tiền mặt' }, { value: 'transfer', label: 'Chuyển khoản' }, { value: 'credit', label: 'Ghi nợ' },
]
export const PREPAID_METHODS = METHODS.slice(0, 2)
export const MAX_QUANTITY = 999
export const MAX_NAME = 100

export const totalOf = (lines) => lines.reduce((sum, l) => sum + l.quantity * l.price, 0)

/** Dòng đang gõ, tính luôn vào tổng khi đã có giá. */
export function typedLine(d) {
  return Number(d.price) ? { name: clean(d.name), quantity: Number(d.quantity) || 1, price: Number(d.price), category: d.category } : null
}

/** Các dòng sẽ lưu: đã thêm và đang gõ. */
export function allLines(d) {
  const typed = typedLine(d)
  return typed ? [...d.lines, typed] : d.lines
}

/** Các dòng in trên tờ hóa đơn; đơn dài thì phần còn lại gộp thành một câu, để nút Lưu không bị đẩy xuống. */
export function receipt(d, most = 5) {
  const lines = allLines(d)
  const shown = lines.length > most ? lines.slice(0, most - 1) : lines
  const rest = lines.length - shown.length
  return { shown, note: !lines.length ? 'Chưa có sản phẩm nào' : rest ? `và ${rest} sản phẩm nữa` : null }
}

export const clearTyped = { name: '', quantity: '', price: '', category: '' }

/** Tiền trả lại, số ghi nợ, và vì sao chưa lưu được (blocked là chữ trên nút Lưu). */
export function payment(d) {
  const total = totalOf(allLines(d))
  const given = d.method === 'transfer' ? 0 : Number(d.received) || 0
  const credit = d.method === 'credit'
  const short = d.method === 'cash' && given > 0 && given < total
  const noName = Number(d.price) > 0 && !clean(d.name)
  const noPrice = clean(d.name) && !Number(d.price)
  let blocked = null
  if (noName) blocked = 'Ghi tên sản phẩm đã'
  else if (noPrice) blocked = 'Ghi giá sản phẩm đã'
  else if (!total) blocked = 'Chưa có sản phẩm nào'
  else if (short) blocked = 'Chưa đủ tiền'
  else if (credit && !clean(d.customer)) blocked = 'Ghi tên khách đã'
  else if (credit && given >= total) blocked = 'Khách đã trả đủ'
  return {
    total, given, short, noName, noPrice, blocked,
    label: credit ? 'Ghi nợ' : short ? 'Còn thiếu' : 'Trả lại',
    amount: credit ? Math.max(0, total - given) : given && total ? Math.abs(given - total) : 0,
  }
}

/** Mệnh giá gợi ý: làm tròn tổng đơn lên các tờ hay gặp. */
export const quickAmounts = (total) =>
  total ? [...new Set([50_000, 100_000, 500_000].map((note) => Math.ceil(total / note) * note))].filter((v) => v > total) : []

export function toRequest(d) {
  const credit = d.method === 'credit'
  const paid = credit ? Number(d.received) || 0 : null
  return {
    payment_method: d.method,
    customer_name: credit ? clean(d.customer) : null,
    paid_amount: paid,
    prepaid_method: paid ? d.prepaidMethod : null,
    items: allLines(d).map((l) => ({
      product_name: l.name, quantity: l.quantity, sale_price: l.price, category: l.category || null,
    })),
  }
}

/** Đơn máy chủ trả về có đúng là đơn vừa gửi không. */
export function isSameOrder(sent, order) {
  return sent.payment_method === order.payment_method &&
    nameKey(sent.customer_name || '') === nameKey(order.customer_name || '') &&
    (sent.paid_amount === null || sent.paid_amount === order.paid_amount) &&
    sent.prepaid_method === order.prepaid_method &&
    sent.items.length === order.items.length &&
    sent.items.every((i, n) => {
      const o = order.items[n]
      return nameKey(i.product_name) === nameKey(o.product_name) && i.quantity === o.quantity && i.sale_price === o.sale_price
    })
}

/** Điều cần nói với người bán ngay sau khi lưu (FR-15). */
export function savedMessage(order, given, edited) {
  const change = order.payment_method === 'cash' && given > order.total_amount ? given - order.total_amount : 0
  return {
    code: order.order_code, edited,
    title: `${edited ? 'Đã lưu thay đổi của đơn' : 'Đã lưu đơn'} ${order.order_code}, ${formatMoney(order.total_amount)} đ`,
    result: order.debt_amount ? `${order.customer_name} nợ ${formatMoney(order.debt_amount)}`
      : change ? `Trả lại khách ${formatMoney(change)}` : 'Không phải trả lại',
  }
}
