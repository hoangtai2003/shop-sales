import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'

/** Tên không trùng giữa các lần chạy. Bắt đầu bằng phần riêng để gợi ý tìm ra ngay. */
export const unique = (name) => `${name} ${randomUUID().slice(0, 8)}`

export async function makeOrder(request, items, fields = {}) {
  const response = await request.post('/api/orders', {
    data: {
      idempotency_key: randomUUID(), payment_method: 'cash', customer_name: null, paid_amount: null, prepaid_method: null,
      items: items.map(([product_name, quantity, sale_price]) => ({ product_name, quantity, sale_price, category: null })), ...fields,
    },
  })
  expect(response.status(), await response.text()).toBe(201)
  return response.json()
}

export const field = (page, name) => page.getByLabel(name, { exact: true })
export const button = (page, name) => page.getByRole('button', { name, exact: true })

export async function noSideScroll(page) {
  const extra = await page.evaluate(() => [document.documentElement, document.querySelector('.page')].map((e) => e.scrollWidth - e.clientWidth))
  expect(extra).toEqual([0, 0])
  // Số tiền không được gãy dòng hay tràn khỏi khung
  const broken = await page.locator('.money:visible, .huge:visible, td.num:visible').evaluateAll((all) => all.filter((e) => {
    const text = document.createRange()
    text.selectNodeContents(e)
    const lines = new Set([...text.getClientRects()].map((r) => Math.round(r.bottom / 12)))
    return e.textContent.trim() && !e.querySelector('button') && (lines.size > 2 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')
  }).map((e) => e.textContent))
  expect(broken).toEqual([])
}
