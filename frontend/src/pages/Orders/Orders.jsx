import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/client.js'
import { Choice } from '../../components/Choice.jsx'
import { NextIcon, PreviousIcon } from '../../components/Icons.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { useUrlText } from '../../hooks/useUrlText.js'
import { useToday } from '../../hooks/useVersion.js'
import { addDays, isDate, shortDate, timeOf } from '../../utils/dates.js'
import { formatMoney } from '../../utils/money.js'
import { methodName, OrderDetail } from './OrderDetail.jsx'

const FILTERS = [
  { value: '', label: 'Tất cả' }, { value: 'cash', label: 'Tiền mặt' }, { value: 'transfer', label: 'Chuyển khoản' },
  { value: 'credit', label: 'Ghi nợ' }, { value: 'cancelled', label: 'Đã hủy' },
]
const RULE = 'Đơn đã hủy vẫn nằm trong sổ nhưng không tính vào doanh thu. Đơn hôm nay sửa được; đơn ngày trước chỉ hủy được, và báo cáo ngày đó được tính lại.'

export function Orders() {
  const today = useToday()
  const isDesktop = useIsDesktop()
  const [params, setParams] = useSearchParams()
  const [text, setText, q] = useUrlText('tim')
  const [open, setOpen] = useState(null)
  const wanted = params.get('ngay')
  const date = isDate(wanted) && wanted < today ? wanted : today
  const allDays = params.get('moi_ngay') === '1'
  const filter = FILTERS.some((f) => f.value === params.get('loc')) ? params.get('loc') : ''

  const query = useQuery({
    queryKey: ['orders', 'list', allDays ? 'all' : date, filter, q],
    // Hôm nay thì để máy chủ tự hiểu, phòng khi đồng hồ hai bên lệch nhau lúc nửa đêm
    queryFn: ({ signal }) => api.orders({ date: allDays || date === today ? null : date, q, filter, all_days: allDays }, signal),
    // Đang gõ tìm hoặc đổi bộ lọc thì giữ danh sách cũ; đổi ngày thì không, để khỏi nhầm số của hai ngày
    placeholderData: (old, oldQuery) => (oldQuery?.queryKey[2] === (allDays ? 'all' : date) ? old : undefined),
  })

  const update = (changes) => {
    setOpen(null)
    setParams((p) => {
      for (const [k, v] of Object.entries(changes)) if (v) p.set(k, v); else p.delete(k)
      return p
    }, { replace: true })
  }
  const goTo = (day) => { if (isDate(day) && day <= today) update({ ngay: day === today ? '' : day, moi_ngay: '' }) }

  const list = query.data
  const title = allDays ? 'Sổ đơn mọi ngày' : date === today ? 'Sổ đơn hôm nay' : `Sổ đơn ngày ${shortDate(date)}`
  const subtitle = !list ? '' : allDays ? (list.has_more ? '50 đơn mới nhất' : `${list.orders.length} đơn`) : `Bán được ${formatMoney(list.revenue)}`
  const nothing = !q && !filter ? (allDays ? 'Chưa có đơn nào.' : 'Ngày này chưa có đơn nào.')
    : allDays ? 'Không có đơn nào khớp. Thử gõ ngắn hơn hoặc chọn Tất cả.'
      : 'Không có đơn nào khớp. Bật Mọi ngày để tìm cả sổ, hoặc thử gõ ngắn hơn.'
  // Máy tính luôn mở sẵn một đơn ở cột bên; điện thoại chỉ mở khi chạm
  const selected = list?.orders.some((o) => o.order_code === open) ? open : isDesktop ? list?.orders[0]?.order_code : null

  const days = (
    <div className="days">
      <button type="button" className="round-btn" aria-label="Ngày trước" onClick={() => goTo(addDays(date, -1))}><PreviousIcon /></button>
      <label htmlFor="ngay-so" className="hidden">Chọn ngày</label>
      <input id="ngay-so" type="date" className="date" max={today} value={date} onChange={(e) => goTo(e.target.value)} />
      <button type="button" className="round-btn" aria-label="Ngày sau" disabled={date >= today} onClick={() => goTo(addDays(date, 1))}><NextIcon /></button>
      <button type="button" className="chip chip--soft" aria-pressed={allDays} onClick={() => update({ moi_ngay: allDays ? '' : '1' })}>Mọi ngày</button>
      {(allDays || date !== today) && <button type="button" className="chip chip--soft" onClick={() => goTo(today)}>Hôm nay</button>}
    </div>
  )
  const search = (
    <div className="search">
      <label htmlFor="tim" className="small strong">Tìm đơn</label>
      <input id="tim" type="search" className="field" autoComplete="off" maxLength={200} placeholder="Mã đơn, sản phẩm, khách, số tiền"
        value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  )
  const filters = <Choice label="Lọc đơn" tone="soft" className="choice--scroll" options={FILTERS} value={filter} onChange={(loc) => update({ loc })} />
  const rows = (view) => (
    <Loaded query={query}>{(l) => (l.orders.length ? view(l.orders) : <p className="nothing">{nothing}</p>)}</Loaded>
  )

  if (!isDesktop) {
    return (
      <main className="page m-scroll">
        <div className="m-head"><h1 className="title">{title}</h1><span className="strong">{subtitle}</span></div>
        <div className="m-body">
          {days}{search}{filters}
          {rows((orders) => orders.map((o) => (
            <div key={o.order_code} className="m-order">
              <button type="button" className="m-order__open" aria-expanded={selected === o.order_code}
                onClick={() => setOpen(selected === o.order_code ? null : o.order_code)}>
                <span className="m-order__time">{allDays ? shortDate(o.sold_date) : timeOf(o.sold_at)}</span>
                <span className="grow"><span className="strong block ellipsis">{names(o)}</span>
                  <span className="small">{o.order_code}{allDays && `, ${timeOf(o.sold_at)}`}</span></span>
                <span className="num"><Total order={o} /><span className={`small block ${o.cancelled_at ? 'bad' : ''}`}>{methodName(o)}</span></span>
              </button>
              {selected === o.order_code && <OrderDetail code={o.order_code} compact />}
            </div>
          )))}
          <p className="hint">{RULE}</p>
        </div>
      </main>
    )
  }
  return (
    <main className="page split split--right split--orders">
      <div className="split__main split__main--list">
        <div className="list-head">
          <div><h1 className="title title--page">{title}</h1><div className="muted list-head__sub">{subtitle}&nbsp;</div>{days}</div>
          {search}
        </div>
        {filters}
        {rows((orders) => (
          <table className="table table--pick">
            <thead><tr><th style={{ width: '19%' }}>Mã đơn</th><th style={{ width: '10%' }}>{allDays ? 'Ngày' : 'Giờ'}</th><th>Các sản phẩm</th><th style={{ width: '21%' }}>Cách trả</th><th className="num" style={{ width: '17%' }}>Tổng</th></tr></thead>
            <tbody>{orders.map((o) => (
              <tr key={o.order_code} className={selected === o.order_code ? 'picked' : ''}>
                <td className="nowrap">{o.order_code}</td><td className="muted">{allDays ? shortDate(o.sold_date) : timeOf(o.sold_at)}</td>
                <th scope="row" className="tight"><button type="button" className="row-btn" aria-pressed={selected === o.order_code} onClick={() => setOpen(o.order_code)}>{names(o)}</button></th>
                <td className={o.cancelled_at ? 'bad' : 'muted'}>{methodName(o)}</td><td className="num"><Total order={o} /></td>
              </tr>
            ))}</tbody>
          </table>
        ))}
      </div>
      <aside className="split__side">
        {selected && <><OrderDetail key={selected} code={selected} withDate={allDays} /><p className="side-note small">{RULE}</p></>}
      </aside>
    </main>
  )
}

const names = (o) => o.items.map((i) => i.product_name).join(', ')

const Total = ({ order }) => <span className={`money ${order.cancelled_at ? 'struck' : ''}`}>{formatMoney(order.total_amount)}</span>
