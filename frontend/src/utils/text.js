// Cùng cách chuẩn hóa với máy chủ (backend/app/utils/text.py)
export const clean = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ')

/** Để so trùng: chữ thường, GIỮ dấu (BR-12). */
export const nameKey = (s) => clean(s).toLowerCase()

/** Để tìm: chữ thường, bỏ dấu. */
export const nameSearch = (s) =>
  nameKey(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
