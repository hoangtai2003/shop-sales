import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/client.js'
import { Choice } from '../../components/Choice.jsx'
import { MoneyInput } from '../../components/MoneyInput.jsx'
import { ErrorNote } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { reloadAll } from '../../hooks/useVersion.js'
import { clean, nameKey } from '../../utils/text.js'
import { CATEGORIES, MAX_NAME } from '../Sell/order.js'

/** Sửa tên, giá bán, nhóm. Tên trùng sản phẩm khác thì báo trước rồi mới gộp, vì gộp không lấy lại được (FR-41, FR-47). */
export function ProductForm({ product, catalog, onClose }) {
  const client = useQueryClient()
  const isDesktop = useIsDesktop()
  const [name, setName] = useState(product.name)
  const [price, setPrice] = useState(String(product.sale_price))
  const [category, setCategory] = useState(product.category)
  const [taken, setTaken] = useState(null) // sản phẩm trùng tên do máy khác vừa tạo
  const key = nameKey(name)
  const twin = key === nameKey(product.name) ? null
    : catalog.find((p) => p.id !== product.id && nameKey(p.name) === key) || (taken && nameKey(taken.name) === key ? taken : null)

  const save = useMutation({
    mutationFn: () => {
      if (twin) return api.mergeProduct(product.id, twin.id)
      // Chỉ gửi ô đã đổi, để không đè lên thứ máy khác vừa sửa
      const changes = {}
      if (clean(name) !== product.name) changes.name = clean(name)
      if (Number(price) !== product.sale_price) changes.sale_price = Number(price)
      if (category !== product.category) changes.category = category
      return api.editProduct(product.id, changes)
    },
    onSuccess: onClose,
    onError: (e) => { if (e.code === 'PRODUCT_NAME_EXISTS') setTaken(e.data.existing_product) },
    onSettled: () => reloadAll(client),
  })
  const missing = !clean(name) ? 'Ghi tên sản phẩm đã' : !twin && !Number(price) ? 'Ghi giá bán đã' : null
  const label = twin ? 'Gộp hai sản phẩm' : 'Lưu sản phẩm'

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!missing && !save.isPending) save.mutate() }}>
      <h2 className="title">Sửa sản phẩm</h2>
      <fieldset className="stack" disabled={save.isPending}>
        <div>
          <label htmlFor="sua-ten" className="strong">Tên sản phẩm</label>
          <input id="sua-ten" className={`field ${isDesktop ? 'field--box' : 'field--name'}`} autoComplete="off" autoFocus maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {twin ? <p role="status">Đã có sản phẩm {twin.name}. Lưu thì hai sản phẩm gộp làm một, giữ giá của {twin.name}. Gộp rồi không tách lại được.</p> : <>
          <div>
            <label htmlFor="sua-gia" className="strong">Giá bán</label>
            <MoneyInput id="sua-gia" className={isDesktop ? 'field--box field--number' : 'field--amount'} value={price} onChange={setPrice} />
          </div>
          <Choice label="Nhóm hàng" tone="soft" options={CATEGORIES.map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} />
        </>}
      </fieldset>
      {save.error?.code !== 'PRODUCT_NAME_EXISTS' && <ErrorNote error={save.error} />}
      <div className="actions">
        <button type="submit" className="btn btn--submit grow" disabled={!!missing || save.isPending}>{save.isPending ? (twin ? 'Đang gộp…' : 'Đang lưu…') : missing || label}</button>
        <button type="button" className="btn btn--soft" onClick={onClose}>Đóng</button>
      </div>
    </form>
  )
}
