import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client.js'
import { Huge } from '../../components/Huge.jsx'
import { Cut, Receipt } from '../../components/Receipt.jsx'
import { ErrorNote, Loaded } from '../../components/Status.jsx'
import { clearEdit, readEdit } from '../../hooks/useDraft.js'
import { reloadAll } from '../../hooks/useVersion.js'
import { dateOf, shortDate, timeOf } from '../../utils/dates.js'
import { formatMoney } from '../../utils/money.js'

const METHOD = { cash: 'Tiền mặt', transfer: 'Chuyển khoản', credit: 'Ghi nợ' }
export const methodName = (o) => (o.cancelled_at ? 'Đã hủy' : METHOD[o.payment_method])

/** Chi tiết một đơn. compact là phần mở ra dưới dòng đơn trên điện thoại. */
export function OrderDetail({ code, compact, withDate }) {
  const query = useQuery({ queryKey: ['orders', 'detail', code], queryFn: ({ signal }) => api.order(code, signal) })
  return (
    <div className={compact ? 'm-order__detail' : 'detail'}>
      <Loaded query={query} rows={3}>{(o) => <DetailView o={o} compact={compact} withDate={withDate} />}</Loaded>
    </div>
  )
}

function DetailView({ o, compact, withDate }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  // Bấm nhầm thì có ngay nút ngược lại kế bên, nên không hỏi lại (FR-47)
  const toggle = useMutation({
    mutationFn: () => (o.cancelled_at ? api.restoreOrder(o.order_code) : api.cancelOrder(o.order_code)),
    onSuccess: (order) => {
      client.setQueryData(['orders', 'detail', o.order_code], order)
      if (order.cancelled_at && readEdit()?.code === o.order_code) clearEdit()
    },
    onSettled: () => reloadAll(client),
  })
  const edit = () => {
    if (readEdit()?.code !== o.order_code) clearEdit()
    navigate(`/ban-hang?sua=${encodeURIComponent(o.order_code)}`)
  }
  const cancelled = o.cancelled_at && `Hủy lúc ${timeOf(o.cancelled_at)}, ${shortDate(dateOf(o.cancelled_at))}`
  const edited = !o.cancelled_at && o.edited_at && `Sửa lúc ${timeOf(o.edited_at)}, tổng cũ ${formatMoney(o.previous_total)}`
  const prepaid = o.prepaid_method ? `Trả trước, ${METHOD[o.prepaid_method].toLowerCase()}` : 'Trả trước'
  const toggleLabel = toggle.isPending ? (o.cancelled_at ? 'Đang khôi phục…' : 'Đang hủy…') : o.cancelled_at ? 'Khôi phục đơn' : 'Hủy đơn'

  const debt = o.payment_method === 'credit' && <div>
    <div className="row-between"><span>{prepaid}</span><span className="strong">{formatMoney(o.paid_amount)}</span></div>
    <div className="row-between strong"><span>{o.customer_name} nợ</span><span>{formatMoney(o.debt_amount)}</span></div>
  </div>
  const actions = <>
    <ErrorNote error={toggle.error} />
    <div className="detail__actions">
      {o.editable && <button type="button" className="btn btn--main" disabled={toggle.isPending} onClick={edit}>Sửa đơn</button>}
      <button type="button" className={`btn ${o.cancelled_at ? 'btn--soft' : 'btn--bad'}`} disabled={toggle.isPending} onClick={() => toggle.mutate()}>{toggleLabel}</button>
    </div>
  </>

  if (compact) {
    return <>
      {o.items.map((i, n) => (
        <div key={n} className="detail__line">
          <span>{i.product_name}, {i.quantity} × {formatMoney(i.sale_price)}</span><span className="strong nowrap">{formatMoney(i.amount)}</span>
        </div>
      ))}
      {debt}
      {cancelled && <div className="small bad">{cancelled}</div>}
      {edited && <div className="small">{edited}</div>}
      {actions}
    </>
  }
  return <>
    <Receipt>
      <div>
        <h2 className="receipt__title">{o.order_code}</h2>
        <div className={`receipt__sub ${o.cancelled_at ? 'bad' : 'muted'}`}>{withDate && `${shortDate(o.sold_date)} lúc `}{timeOf(o.sold_at)}, {methodName(o)}</div>
        {cancelled && <div className="receipt__sub bad">{cancelled}</div>}
        {edited && <div className="receipt__sub muted">{edited}</div>}
      </div>
      <Cut />
      {o.items.map((i, n) => (
        <div key={n} className="receipt__row">
          <span><span className="strong block">{i.product_name}</span><span className="small">{i.quantity} × {formatMoney(i.sale_price)}</span></span>
          <span className="money">{formatMoney(i.amount)}</span>
        </div>
      ))}
      <Cut />
      <div className="receipt__row"><span className="receipt__result">Tổng</span><Huge className={o.cancelled_at ? 'struck' : ''} value={o.total_amount} largest={32} /></div>
      {debt}
    </Receipt>
    {actions}
  </>
}
