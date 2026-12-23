import { useCallback, useEffect, useState } from 'react'
import { newKey } from '../utils/uuid.js'

// Hai ô riêng: đơn đang nhập dở vẫn nằm yên trong lúc sửa một đơn khác (FR-48)
const NEW = 'sbh.don-dang-nhap'
const EDIT = 'sbh.don-dang-sua'

/**
 * key: idempotency_key của đơn mới. attempted: đã từng gửi lên, nên có thể máy chủ đã lưu mà mình chưa nhận được trả lời.
 * name, quantity, price, category: dòng đang gõ, chưa bấm Thêm.
 */
export const emptyDraft = () => ({
  code: null, key: newKey(), attempted: false,
  lines: [], name: '', quantity: '', price: '', category: '',
  method: 'cash', received: '', customer: '', prepaidMethod: 'cash',
})

export const draftFromOrder = (o) => ({
  ...emptyDraft(),
  code: o.order_code,
  lines: o.items.map((i) => ({ name: i.product_name, quantity: i.quantity, price: i.sale_price, category: i.category })),
  method: o.payment_method,
  customer: o.customer_name || '',
  received: o.payment_method === 'credit' && o.paid_amount ? String(o.paid_amount) : '',
  prepaidMethod: o.prepaid_method || 'cash',
})

function read(slot) {
  try {
    const saved = JSON.parse(localStorage.getItem(slot))
    return saved && Array.isArray(saved.lines) && saved.key ? { ...emptyDraft(), ...saved } : null
  } catch {
    return null
  }
}

function write(slot, draft) {
  try {
    localStorage.setItem(slot, JSON.stringify(draft))
  } catch {
    // Trình duyệt chặn hoặc hết chỗ: vẫn bán được, chỉ là tải lại trang thì mất đơn đang nhập
  }
}

export const readNew = () => read(NEW) || emptyDraft()
export const readEdit = () => read(EDIT)
export const clearEdit = () => localStorage.removeItem(EDIT)

/** Đơn đang nhập, tự lưu lại sau mỗi lần đổi (FR-46). change nhận các trường cần đổi, hoặc hàm trả về chúng. */
export function useDraft(initial) {
  const [draft, setDraft] = useState(initial)
  useEffect(() => write(draft.code ? EDIT : NEW, draft), [draft])
  const change = useCallback(
    (fields) => setDraft((d) => ({ ...d, ...(typeof fields === 'function' ? fields(d) : fields) })), [])
  return [draft, change]
}
