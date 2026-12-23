import { ApiError, api } from '../../api/client.js'
import { formatMoney } from '../../utils/money.js'
import { newKey } from '../../utils/uuid.js'
import { isSameOrder, toRequest } from './order.js'

/**
 * Lưu đơn mới hoặc đơn đang sửa. mark ghi lại vào đơn đang nhập, và phải chạy TRƯỚC khi gửi:
 * nếu mất mạng hay tải lại trang giữa chừng thì lần sau vẫn biết khóa này đã từng gửi (NFR-03, NFR-05).
 */
export async function saveOrder(draft, mark) {
  const body = toRequest(draft)
  if (draft.code) return api.editOrder(draft.code, body)

  mark({ attempted: true })
  const first = await api.createOrder({ ...body, idempotency_key: draft.key })
  if (first.status === 201 || isSameOrder(body, first.data)) return first.data

  if (!draft.attempted) {
    // Khóa đã dùng cho đơn khác, ví dụ hai thẻ trình duyệt cùng mở: đây là đơn mới thật sự
    const key = newKey()
    mark({ key })
    return (await api.createOrder({ ...body, idempotency_key: key })).data
  }
  // Lần bấm trước đã lưu nhưng mất mạng nên không nhận được trả lời, rồi người bán sửa thêm: cập nhật chính đơn đó
  const { order_code: code, total_amount: total } = first.data
  try {
    return await api.editOrder(code, body)
  } catch (error) {
    if (error.status !== 409) throw error
    mark({ key: newKey(), attempted: false })
    throw new ApiError(409, {
      code: 'SAVED_BEFORE',
      message: `Lần bấm trước đã lưu đơn ${code}, ${formatMoney(total)} đ. Xem lại trong Sổ đơn trước khi lưu tiếp.`,
    })
  }
}
