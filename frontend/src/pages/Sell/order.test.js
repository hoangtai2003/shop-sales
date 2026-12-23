import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('../../api/client.js', () => ({
  ApiError: class ApiError extends Error {
    constructor(status, body) { super(body.message); Object.assign(this, { status, code: body.code }) }
  },
  api: { createOrder: vi.fn(), editOrder: vi.fn() },
}))
const { api, ApiError } = await import('../../api/client.js')
const { payment, quickAmounts, receipt, savedMessage, toRequest } = await import('./order.js')
const { saveOrder } = await import('./saveOrder.js')

const line = (name, quantity, price) => ({ name, quantity, price, category: '' })
const draft = (fields) => ({
  code: null, key: 'K1', attempted: false, lines: [line('Chảo', 1, 350000)], name: '', quantity: '', price: '', category: '',
  method: 'cash', received: '', customer: '', prepaidMethod: 'cash', ...fields,
})

describe('tính tiền', () => {
  test('AT-03 trả lại 150.000', () => expect(payment(draft({ received: '500000' }))).toMatchObject({ amount: 150000, blocked: null }))
  test('AT-04 thiếu 150.000 thì không lưu', () =>
    expect(payment(draft({ received: '200000' }))).toMatchObject({ amount: 150000, label: 'Còn thiếu', blocked: 'Chưa đủ tiền' }))
  test('để trống là đưa vừa đủ', () => expect(payment(draft())).toMatchObject({ amount: 0, blocked: null }))
  test('dòng đang gõ được tính vào đơn', () => {
    const d = draft({ name: ' Rổ  nhựa ', price: '20000', quantity: '2' })
    expect(payment(d).total).toBe(390000)
    expect(toRequest(d).items[1]).toMatchObject({ product_name: 'Rổ nhựa', quantity: 2 })
  })
  test.each([
    [{ price: '35000' }, 'Ghi tên sản phẩm đã'], [{ name: 'Rổ' }, 'Ghi giá sản phẩm đã'], [{ lines: [] }, 'Chưa có sản phẩm nào'],
    [{ method: 'credit' }, 'Ghi tên khách đã'], [{ method: 'credit', customer: 'Lan', received: '350000' }, 'Khách đã trả đủ'],
  ])('chưa lưu được: %j', (fields, blocked) => expect(payment(draft(fields)).blocked).toBe(blocked))
  test('ghi nợ', () => {
    const d = draft({ method: 'credit', customer: ' Cô Lan ', received: '60000', prepaidMethod: 'transfer' })
    expect(payment(d)).toMatchObject({ amount: 290000, label: 'Ghi nợ', blocked: null })
    expect(toRequest(d)).toMatchObject({ customer_name: 'Cô Lan', paid_amount: 60000, prepaid_method: 'transfer' })
    expect(toRequest({ ...d, received: '' })).toMatchObject({ paid_amount: 0, prepaid_method: null })
  })
  test('hóa đơn: có cả dòng đang gõ, đơn dài thì gộp phần cuối', () => {
    const lines = (n) => Array.from({ length: n }, (_, i) => line(`Bát ${i}`, 1, 1000))
    expect(receipt(draft({ lines: [] }))).toEqual({ shown: [], note: 'Chưa có sản phẩm nào' })
    expect(receipt(draft({ lines: lines(4), price: '5000' }))).toMatchObject({ shown: { length: 5 }, note: null })
    expect(receipt(draft({ lines: lines(7) }))).toMatchObject({ shown: { length: 4 }, note: 'và 3 sản phẩm nữa' })
  })
  test('mệnh giá gợi ý', () => expect([quickAmounts(210000), quickAmounts(500000), quickAmounts(0)]).toEqual([[250000, 300000, 500000], [], []]))
})

describe('lưu đơn', () => {
  const reply = (d, code = 'DH1') => ({
    order_code: code, total_amount: 350000, payment_method: d.method, customer_name: null, paid_amount: 350000, prepaid_method: null, debt_amount: 0,
    items: d.lines.map((l) => ({ product_name: l.name, quantity: l.quantity, sale_price: l.price })),
  })
  let marks
  const mark = (m) => marks.push(m)
  beforeEach(() => { marks = []; vi.resetAllMocks() })

  test('gửi lại sau khi mất mạng thì nhận đúng đơn đã lưu', async () => {
    const d = draft({ attempted: true })
    api.createOrder.mockResolvedValue({ status: 200, data: reply(d) })
    expect((await saveOrder(d, mark)).order_code).toBe('DH1')
    expect(api.editOrder).not.toHaveBeenCalled()
  })
  test('sửa thêm sau khi mất mạng thì cập nhật chính đơn đó, không mất dòng mới', async () => {
    const d = draft({ attempted: true, lines: [line('Chảo', 1, 350000), line('Rổ', 1, 20000)] })
    api.createOrder.mockResolvedValue({ status: 200, data: reply(draft()) })
    api.editOrder.mockResolvedValue({ order_code: 'DH1' })
    await saveOrder(d, mark)
    expect(api.editOrder).toHaveBeenCalledWith('DH1', toRequest(d))
  })
  test('hai thẻ dùng chung khóa thì tạo đơn mới, không đè đơn của thẻ kia', async () => {
    const d = draft({ lines: [line('Rổ', 1, 20000)] })
    api.createOrder.mockResolvedValueOnce({ status: 200, data: reply(draft()) }).mockResolvedValueOnce({ status: 201, data: reply(d, 'DH2') })
    expect((await saveOrder(d, mark)).order_code).toBe('DH2')
    expect(api.createOrder.mock.calls[1][0].idempotency_key).not.toBe('K1')
    expect(api.editOrder).not.toHaveBeenCalled()
  })
  test('đơn đã lưu hôm qua không sửa được thì báo rõ và đổi khóa', async () => {
    api.createOrder.mockResolvedValue({ status: 200, data: reply(draft()) })
    api.editOrder.mockRejectedValue(new ApiError(409, { code: 'ORDER_NOT_EDITABLE', message: '' }))
    await expect(saveOrder(draft({ attempted: true, lines: [line('Rổ', 1, 1)] }), mark)).rejects.toThrow('đã lưu đơn DH1, 350.000 đ')
    expect(marks.at(-1)).toMatchObject({ attempted: false })
  })
  test('đánh dấu đã gửi trước khi gửi', async () => {
    api.createOrder.mockImplementation(async () => { expect(marks).toEqual([{ attempted: true }]); return { status: 201, data: reply(draft()) } })
    await saveOrder(draft(), mark)
    expect.assertions(1)
  })
  test('câu báo sau khi lưu', () => {
    expect(savedMessage(reply(draft()), 500000, false)).toMatchObject({ title: 'Đã lưu đơn DH1, 350.000 đ', result: 'Trả lại khách 150.000' })
    expect(savedMessage({ ...reply(draft()), payment_method: 'credit', debt_amount: 90000, customer_name: 'Cô Lan' }, 0, true))
      .toMatchObject({ title: 'Đã lưu thay đổi của đơn DH1, 350.000 đ', result: 'Cô Lan nợ 90.000' })
  })
})
