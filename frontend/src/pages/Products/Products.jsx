import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { api } from '../../api/client.js'
import { Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { useUrlText } from '../../hooks/useUrlText.js'
import { formatMoney } from '../../utils/money.js'
import { nameSearch } from '../../utils/text.js'
import { CostInput } from './CostInput.jsx'
import { ProductForm } from './ProductForm.jsx'

const PAGE = 100 // danh mục có thể tới 5.000 dòng, mỗi dòng một ô nhập

export function Products() {
  const isDesktop = useIsDesktop()
  const [text, setText] = useUrlText('tim')
  const [editing, setEditing] = useState(null)
  const [limit, setLimit] = useState(PAGE)
  const wanted = useDeferredValue(nameSearch(text))
  // Tải cả danh mục một lần rồi tìm ngay trên máy, nên đếm đủ số sản phẩm và biết tên nào bị trùng
  const query = useQuery({ queryKey: ['catalog'], queryFn: ({ signal }) => api.catalog(signal) })
  const all = query.data || []
  const found = wanted ? all.filter((p) => nameSearch(p.name).includes(wanted)) : all
  const shown = found.slice(0, limit)
  const product = all.find((p) => p.id === editing)

  const title = query.data ? `${formatMoney(all.length)} sản phẩm` : 'Sản phẩm'
  const intro = 'Sản phẩm mới tự vào đây sau lần bán đầu tiên. Nhập giá gốc để báo cáo tính lãi.'
  const search = (
    <div className="search">
      <label htmlFor="tim-sp" className="small strong">Tìm sản phẩm</label>
      <input id="tim-sp" type="search" className="field" autoComplete="off" placeholder="Tên sản phẩm" value={text}
        onChange={(e) => { setText(e.target.value); setLimit(PAGE) }} />
    </div>
  )
  const form = product && <ProductForm key={product.id} product={product} catalog={all} onClose={() => setEditing(null)} />
  const priceNote = <p className="price-note">Đổi giá chỉ áp dụng cho lần bán sau. Đơn cũ giữ nguyên số tiền.</p>
  const more = found.length > limit && (
    <button type="button" className="btn btn--soft more" onClick={() => setLimit(limit + PAGE)}>Hiện thêm, còn {formatMoney(found.length - limit)} sản phẩm</button>
  )
  const nothing = <p className="nothing">{all.length ? 'Chưa có sản phẩm nào tên như vậy. Thử gõ ngắn hơn.' : 'Chưa có sản phẩm. Sản phẩm tự vào đây sau lần bán đầu tiên.'}</p>

  if (!isDesktop) {
    return (
      <main className="page m-scroll">
        <div className="m-head"><h1 className="title">{title}</h1></div>
        <div className="m-body">
          {form ? <>{form}{priceNote}</> : <>
            <p className="muted">{intro}</p>
            {search}
            <Loaded query={query}>{() => (shown.length === 0 ? nothing : <>
              <div className="m-product m-product--head small"><span className="grow">Chạm tên để sửa</span><span className="m-product__cost num">Giá gốc</span><span className="m-product__price num">Giá bán</span></div>
              <div data-costs>{shown.map((p) => (
                <div key={p.id} className="m-product">
                  <button type="button" className="m-product__name" aria-label={`Sửa ${p.name}`} onClick={() => setEditing(p.id)}>
                    <span className="strong block">{p.name}</span><span className="small">{p.category}, bán {formatMoney(p.quantity_sold)}</span>
                  </button>
                  <div className="m-product__cost"><CostInput product={p} /></div>
                  <span className="m-product__price num money">{formatMoney(p.sale_price)}</span>
                </div>
              ))}</div>
              {more}
            </>)}</Loaded>
          </>}
        </div>
      </main>
    )
  }
  return (
    <main className="page split split--right split--wide">
      <div className="split__main split__main--list">
        <div className="list-head"><div><h1 className="title title--page">{title}</h1><p className="muted">{intro}</p></div>{search}</div>
        <Loaded query={query}>{() => (shown.length === 0 ? nothing : <>
          <div className="table-scroll"><table className="table table--pick" style={{ minWidth: 620 }}>
            <thead><tr><th>Sản phẩm</th><th style={{ width: '17%' }}>Nhóm</th><th className="num" style={{ width: '19%' }}>Giá gốc</th><th className="num" style={{ width: '15%' }}>Giá bán</th><th className="num" style={{ width: '11%' }}>Đã bán</th><th className="num" style={{ width: '8%' }}>Sửa</th></tr></thead>
            <tbody data-costs>{shown.map((p) => (
              <tr key={p.id} className={editing === p.id ? 'picked' : ''}>
                <th scope="row">{p.name}</th><td className="muted">{p.category}</td><td className="tight"><CostInput product={p} /></td>
                <td className="num money">{formatMoney(p.sale_price)}</td><td className="num">{formatMoney(p.quantity_sold)}</td>
                <td className="num tight"><button type="button" className="link" aria-label={`Sửa ${p.name}`} onClick={() => setEditing(p.id)}>Sửa</button></td>
              </tr>
            ))}</tbody>
          </table></div>
          {more}
        </>)}</Loaded>
      </div>
      {form && <aside className="split__side"><div className="card">{form}</div>{priceNote}</aside>}
    </main>
  )
}
