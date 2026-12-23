import { expect, test } from '@playwright/test'
import { makeOrder, noSideScroll, unique } from './helpers.js'

// Mọi màn hình ở mọi cỡ: không kéo ngang cả trang, nút đủ to, không lỗi trong console (FR-42, NFR-09)
for (const path of ['/ban-hang', '/hom-nay', '/bao-cao', '/so-don', '/so-no', '/san-pham']) {
  test(`${path} vừa màn hình`, async ({ page, request }, info) => {
    const problems = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(e.message))
    await makeOrder(request, [[unique('Bộ nồi inox năm đáy có nắp kính loại lớn'), 2, 1_547_000]],
      { payment_method: 'credit', customer_name: unique('Cô Lan bán bún đầu ngõ chợ'), paid_amount: 0 })
    await page.goto(path)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.locator('.skeleton')).toHaveCount(0)
    await noSideScroll(page)
    const small = await page.locator('button:visible, input:visible, a:visible').evaluateAll((all) =>
      all.map((e) => [e.textContent || e.id, e.getBoundingClientRect().height]).filter(([, h]) => h < 43.5))
    expect(small).toEqual([])
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}${path.replace('/', '-')}.png` })
    expect(problems).toEqual([])
  })
}
