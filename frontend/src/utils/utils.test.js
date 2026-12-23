import { describe, expect, test } from 'vitest'
import { pressKey } from '../components/NumberPad.jsx'
import { addDays, timeOf } from './dates.js'
import { formatMoney, parseMoney } from './money.js'
import { nameKey, nameSearch } from './text.js'

describe('tiền', () => {
  test('hiện có dấu chấm', () => {
    expect([1547000, 0, 999, -50000].map(formatMoney)).toEqual(['1.547.000', '0', '999', '−50.000'])
  })
  test.each([['45k', '45000'], ['45.000', '45000'], ['1.500K', '1500000'], ['007', '7'], ['k', ''], ['abc', ''], ['99.999.999', '99999999']])(
    '%s → %s', (text, digits) => expect(parseMoney(text)).toBe(digits))
  test('quá giới hạn thì từ chối', () => {
    expect(parseMoney('100.000.000')).toBeNull()
    expect(parseMoney('100.000k')).toBeNull()
  })
  test('bàn phím số', () => {
    expect(pressKey('', '000', 999)).toBe('')
    expect(pressKey('4', '5', 999)).toBe('45')
    expect(pressKey('999', '9', 999)).toBe('999')
    expect(pressKey('45', 'back', 999)).toBe('4')
    expect(pressKey('45', 'clear', 999)).toBe('')
  })
})

test('tên: khác dấu là hai sản phẩm, tìm thì bỏ dấu (BR-12)', () => {
  expect(nameKey('  bàn   CHẢI ')).toBe(nameKey('Bàn chải'))
  expect(nameKey('Bàn chải')).not.toBe(nameKey('Bạn chải'))
  expect(nameSearch('Đĩa Sứ')).toBe('dia su')
  expect(nameKey('Bàn'.normalize('NFD'))).toBe('bàn')
})

test('ngày qua tháng và năm; giờ lấy theo chuỗi của máy chủ', () => {
  expect([addDays('2026-12-31', 1), addDays('2026-03-01', -1)]).toEqual(['2027-01-01', '2026-02-28'])
  expect(timeOf('2026-12-23T00:30:00.5+07:00')).toBe('00:30')
})
