// Ngày là chuỗi YYYY-MM-DD. Giờ máy chủ gửi về luôn kèm +07:00, nên cắt chuỗi là ra giờ Việt Nam
// mà không phụ thuộc múi giờ của điện thoại hay máy tính.
export const timeOf = (at) => at.slice(11, 16)
export const dateOf = (at) => at.slice(0, 10)
export const shortDate = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '') && !Number.isNaN(Date.parse(s))

/** Chỉ dùng khi chưa hỏi được ngày của máy chủ. */
export const deviceToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
