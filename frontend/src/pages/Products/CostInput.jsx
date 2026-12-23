import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { api } from '../../api/client.js'
import { MoneyInput } from '../../components/MoneyInput.jsx'
import { reloadAll } from '../../hooks/useVersion.js'

/**
 * Ô giá gốc ngay trong danh sách: Enter xuống dòng kế, rời ô thì lưu (FR-38).
 * Đang gõ thì giữ chữ của người dùng, số liệu tự tải lại không đè lên (FR-49).
 */
export function CostInput({ product }) {
  const client = useQueryClient()
  const id = useId()
  const [typed, setTyped] = useState(null)
  const [focused, setFocused] = useState(false)
  const [note, setNote] = useState(null)
  const current = product.cost_price ? String(product.cost_price) : ''
  const save = useMutation({
    mutationFn: (cost) => api.editProduct(product.id, { cost_price: cost }),
    onSuccess: (saved, cost) => {
      client.setQueryData(['catalog'], (list) => list?.map((p) => (p.id === saved.id ? saved : p)))
      setTyped((t) => (t === String(cost) ? null : t)) // đã gõ tiếp số khác thì giữ lại
      reloadAll(client)
    },
  })

  const commit = () => {
    setFocused(false)
    if (typed === null || typed === current) return setTyped(null)
    if (!typed) {
      setTyped(null)
      return setNote('Giá gốc đã nhập thì không xóa trống được.')
    }
    save.mutate(Number(typed))
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setTyped(null)
      save.reset()
    }
    if (e.key !== 'Enter') return
    const inputs = [...e.target.closest('[data-costs]').querySelectorAll('input')]
    const next = inputs[inputs.indexOf(e.target) + 1]
    if (next) next.focus()
    else e.target.blur()
  }

  const message = save.isPending ? 'Đang lưu…' : save.error ? `Chưa lưu. ${save.error.message}` : note
    || (focused && product.cost_correctable ? 'Sửa hôm nay thì lãi các đơn đã bán được tính lại.' : null)
  return <>
    <MoneyInput className="field--cost" aria-label={`Giá gốc của ${product.name}`} aria-describedby={message ? id : undefined} placeholder="Chưa nhập"
      value={typed ?? current} onFocus={() => { setFocused(true); setNote(null) }} onBlur={commit} onKeyDown={onKeyDown}
      onChange={(v) => { setTyped(v); save.reset() }} />
    {message && <div id={id} role="status" className={`cost-note ${save.error || note ? 'bad' : ''}`}>
      {message}{save.error && typed && <button type="button" className="link" onClick={() => save.mutate(Number(typed))}>Thử lại</button>}
    </div>}
  </>
}
