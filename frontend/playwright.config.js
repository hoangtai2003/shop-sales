import { defineConfig } from '@playwright/test'

// Các phép thử ghi đơn thật vào CSDL, nên phải tự chỉ rõ địa chỉ, và chỉ dùng CSDL để thử
if (!process.env.E2E_URL) throw new Error('Đặt E2E_URL, ví dụ http://127.0.0.1:8000, nối với CSDL để thử')

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  use: { baseURL: process.env.E2E_URL, channel: 'chrome', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', screenshot: 'only-on-failure' },
  projects: [
    { name: 'may-tinh', testMatch: /desktop|screens/, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'dien-thoai', testMatch: /mobile|screens/, use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'may-360', testMatch: /screens/, use: { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } },
    { name: 'rong-900', testMatch: /screens/, use: { viewport: { width: 900, height: 700 } } },
  ],
})
