import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client.js'
import { BarChart } from '../../components/BarChart.jsx'
import { Choice } from '../../components/Choice.jsx'
import { Huge } from '../../components/Huge.jsx'
import { Cut, MoneyRow, Receipt } from '../../components/Receipt.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { shortDate } from '../../utils/dates.js'
import { formatMoney } from '../../utils/money.js'

const PERIODS = [
  { value: 'today', label: 'Hôm nay' }, { value: '7_days', label: '7 ngày qua' }, { value: 'this_month', label: 'Tháng này' },
]

export function Reports() {
  const [params, setParams] = useSearchParams()
  const period = PERIODS.find((p) => p.value === params.get('ky'))?.value || '7_days'
  const query = useQuery({ queryKey: ['reports', period], queryFn: ({ signal }) => api.report(period, signal) })
  const isDesktop = useIsDesktop()
  const periods = <Choice label="Kỳ báo cáo" className="periods" tone={isDesktop ? 'soft' : ''} options={PERIODS} value={period}
    onChange={(ky) => setParams({ ky }, { replace: true })} />
  return (
    <main className="page split">
      {!query.data && <div className="split__side">{periods}</div>}
      <Loaded query={query} rows={8}>{(r) => <ReportView r={r} periods={periods} isDesktop={isDesktop} />}</Loaded>
    </main>
  )
}

const dayNumber = (date) => Number(date.slice(8))

function chartTitle(r) {
  return r.from.slice(0, 7) === r.to.slice(0, 7) ? `Từng ngày trong tháng ${Number(r.to.slice(5, 7))}`
    : `Từng ngày từ ${shortDate(r.from)} đến ${shortDate(r.to)}`
}

function missingText(products) {
  return products.length > 3 ? `${products.length} sản phẩm chưa có giá gốc.` : `Chưa có giá gốc: ${products.map((p) => p.name).join(', ')}.`
}

function ReportView({ r, periods, isDesktop }) {
  const unknown = r.revenue > 0 && r.cost_amount === 0
  const name = <h1 className="receipt__result">Lãi {PERIODS.find((p) => p.value === r.period).label.toLowerCase()}</h1>
  const everyLabel = isDesktop || r.days.length <= 8
  return <>
    <div className="split__side">
      {!isDesktop && periods}
      <Receipt>
        <MoneyRow label="Doanh thu" value={r.revenue} />
        <MoneyRow label="Trừ tiền gốc" value={r.cost_amount} />
        <MoneyRow label="Trừ phần chưa rõ gốc" value={r.unknown_cost_revenue} />
        <Cut />
        {unknown ? <div>{name}<div className="receipt__unknown">Chưa tính được vì chưa có giá gốc</div></div>
          : <div className={`receipt__row receipt__row--wrap ${r.profit < 0 ? 'bad' : 'good'}`}>{name}<Huge value={r.profit} /></div>}
      </Receipt>
      {r.missing_cost_products.length > 0 && (
        <div className="side-note">
          <p>{missingText(r.missing_cost_products)} Nhập thêm thì lãi mới tính đủ.</p>
          <Link to="/san-pham" className="btn btn--main">Nhập giá gốc</Link>
        </div>
      )}
      <p className="side-note side-note--end small">Đã tính cả tiền bán chịu. Lãi chưa trừ tiền thuê, điện và tiền công.</p>
    </div>
    <div className="split__main">
      {isDesktop && periods}
      {r.days.length > 1 && (
        <section>
          <div className="row-between row-between--wrap">
            <h2 className="title">{chartTitle(r)}</h2>
            <div className="legend"><span className="legend__revenue">Doanh thu</span><span className="legend__profit">Trong đó là lãi</span></div>
          </div>
          <BarChart height={208} description={r.days.map((d) => `Ngày ${shortDate(d.date)}: doanh thu ${formatMoney(d.revenue)}, lãi ${formatMoney(d.profit)}`).join('. ')}
            bars={r.days.map((d) => {
              const n = dayNumber(d.date)
              return { key: d.date, value: d.revenue, part: d.profit, label: everyLabel || n === 1 || n % 5 === 0 ? n : '' }
            })} />
        </section>
      )}
      <section>
        <h2 className="title">Lãi theo sản phẩm</h2>
        {r.products.length === 0 ? <p className="muted">Kỳ này chưa bán đơn nào.</p> : isDesktop ? <ProfitTable products={r.products} /> : (
          r.products.map((p) => (
            <div key={p.product_id} className="m-row">
              <span className="grow"><span className="strong block">{p.name}</span>
                <span className="small">Bán {p.quantity_sold}, thu {formatMoney(p.revenue)}{p.cost_amount !== null && `, gốc ${formatMoney(p.cost_amount)}`}</span></span>
              <Profit p={p} />
            </div>
          ))
        )}
      </section>
    </div>
  </>
}

function Profit({ p }) {
  if (p.profit === null) return <span className="muted strong">Thiếu giá gốc</span>
  return <span className={`money ${p.profit < 0 ? 'bad' : 'good'}`}>{formatMoney(p.profit)}</span>
}

function ProfitTable({ products }) {
  return (
    <table className="table">
      <thead><tr><th>Sản phẩm</th><th className="num">Đã bán</th><th className="num">Doanh thu</th><th className="num">Tiền gốc</th><th className="num">Lãi</th></tr></thead>
      <tbody>{products.map((p) => (
        <tr key={p.product_id}>
          <th scope="row">{p.name}</th><td className="num">{p.quantity_sold}</td><td className="num">{formatMoney(p.revenue)}</td>
          <td className="num">{p.cost_amount === null ? '' : formatMoney(p.cost_amount)}</td><td className="num"><Profit p={p} /></td>
        </tr>
      ))}</tbody>
    </table>
  )
}
