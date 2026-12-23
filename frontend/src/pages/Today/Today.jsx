import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client.js'
import { BarChart } from '../../components/BarChart.jsx'
import { Huge } from '../../components/Huge.jsx'
import { Cut, MoneyRow, Receipt } from '../../components/Receipt.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { formatMoney } from '../../utils/money.js'

export function Today() {
  const query = useQuery({ queryKey: ['today'], queryFn: ({ signal }) => api.today(signal) })
  return <main className="page split"><Loaded query={query} rows={8}>{(t) => <TodayView t={t} />}</Loaded></main>
}

/** Giờ mở cửa thường ngày 7h đến 18h, nới ra khi có bán sớm hoặc muộn hơn. */
function shownHours(byHour) {
  const sold = byHour.filter((h) => h.revenue).map((h) => h.hour)
  const from = Math.min(7, ...sold)
  const to = Math.max(18, ...sold)
  return byHour.filter((h) => h.hour >= from && h.hour <= to)
}

function compare(change) {
  if (!change) return 'bằng hôm qua'
  return change > 0 ? `hơn hôm qua ${formatMoney(change)}` : `còn kém hôm qua ${formatMoney(-change)}`
}

function TodayView({ t }) {
  const isDesktop = useIsDesktop()
  const hours = shownHours(t.by_hour)
  const categories = [...t.by_category].sort((a, b) => b.revenue - a.revenue)
  const most = Math.max(1, categories[0].revenue)
  return <>
    <div className="split__side">
      <Receipt>
        <MoneyRow label="Tiền mặt đã thu" value={t.cash_amount} />
        <MoneyRow label="Chuyển khoản" value={t.transfer_amount} />
        <MoneyRow label="Bán chịu" value={t.credit_amount} />
        {/* Thu nợ cũ đã nằm trong tiền thu ở trên nhưng không phải tiền bán hôm nay */}
        <MoneyRow label="Trừ thu nợ cũ" value={t.debt_collected} />
        <Cut />
        <div>
          <div className="receipt__row"><h1 className="receipt__result">Bán được</h1><Huge value={t.revenue} largest={38} /></div>
          <div className="receipt__note">{t.order_count} đơn, {compare(t.revenue_change)}</div>
        </div>
      </Receipt>
      <p className="side-note">Cộng tiền mặt đã thu với tiền lẻ đầu ngày là số tiền phải có trong két.</p>
    </div>
    <div className="split__main">
      <section>
        <h2 className="title">Bán theo giờ{t.peak_hour !== null && `, đông nhất lúc ${t.peak_hour}h`}</h2>
        <BarChart height={isDesktop ? 246 : 112} gap={0.16}
          description={hours.filter((h) => h.revenue).map((h) => `${h.hour} giờ ${formatMoney(h.revenue)}`).join(', ') || 'Chưa bán đơn nào'}
          bars={hours.map((h) => ({
            key: h.hour, value: h.revenue, label: isDesktop ? `${h.hour}h` : h.hour,
            top: isDesktop && h.revenue ? formatMoney(h.revenue / 1000) : '',
          }))} />
        {isDesktop && <p className="small">Số trên cột tính bằng nghìn đồng.</p>}
      </section>
      <div className="pair">
        <section>
          <h2 className="title">Nhóm hàng</h2>
          {categories.map((c) => (
            <div key={c.category} className="share">
              <div className="row-between"><span>{c.category}</span><span className="money">{formatMoney(c.revenue)}</span></div>
              <div className="share__track"><div style={{ width: `${(c.revenue / most) * 100}%` }} /></div>
            </div>
          ))}
        </section>
        <section>
          <h2 className="title">Sản phẩm bán nhiều</h2>
          {t.top_products.length === 0 ? <p className="muted">Hôm nay chưa bán đơn nào.</p> : (
            <table className="table">
              <thead><tr><th>Sản phẩm</th><th className="num">SL</th><th className="num">Tiền</th></tr></thead>
              <tbody>{t.top_products.map((p) => (
                <tr key={p.product_id}><th scope="row">{p.name}</th><td className="num">{p.quantity_sold}</td><td className="num money">{formatMoney(p.revenue)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  </>
}
