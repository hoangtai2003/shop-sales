import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/client.js'
import { Receipt } from '../../components/Receipt.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { useToday } from '../../hooks/useVersion.js'
import { dateOf, shortDate } from '../../utils/dates.js'
import { formatMoney } from '../../utils/money.js'
import { CustomerDebt } from './CustomerDebt.jsx'

export function Debts() {
  const isDesktop = useIsDesktop()
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const query = useQuery({ queryKey: ['debts', 'list'], queryFn: ({ signal }) => api.debts(signal) })
  const inUrl = /^\d+$/.test(params.get('khach') || '') ? Number(params.get('khach')) : null
  const selected = inUrl || (isDesktop ? query.data?.customers[0]?.customer_id : null)
  const open = (id) => setParams(id ? { khach: id } : {}, { replace: isDesktop })

  const latest = (c) => {
    const day = dateOf(c.last_at)
    return `${c.last_type === 'payment' ? 'Trả' : 'Mua'} ${day === today ? 'hôm nay' : shortDate(day)}`
  }
  const none = <p className="nothing">Không có khách nào đang nợ.</p>

  if (!isDesktop) {
    return (
      <main className="page m-scroll">
        <div className="m-head"><h1 className="title">Khách còn nợ</h1><span className="money">{query.data && formatMoney(query.data.total_debt)}</span></div>
        <div className="m-body">
          {selected ? <>
            <button type="button" className="link" onClick={() => open(null)}>Quay lại danh sách</button>
            <CustomerDebt key={selected} id={selected} />
          </> : (
            <Loaded query={query}>{(d) => <>
              {d.debtor_count === 0 ? none : <p className="muted">{d.debtor_count} khách đang nợ</p>}
              {d.customers.map((c) => (
                <button key={c.customer_id} type="button" className="m-row m-row--btn" onClick={() => open(c.customer_id)}>
                  <span className="grow"><span className="strong block">{c.name}</span><span className="small">{latest(c)}</span></span><Balance c={c} />
                </button>
              ))}
              <p className="hint">Chạm tên khách để thu nợ. Bán chịu ở màn Bán hàng thì khách tự vào đây.</p>
            </>}</Loaded>
          )}
        </div>
      </main>
    )
  }
  return (
    <main className="page split split--right split--wide">
      <div className="split__main split__main--list">
        <Loaded query={query}>{(d) => <>
          <div>
            <h1 className="title title--page">Khách còn nợ {formatMoney(d.total_debt)}</h1>
            <p className="muted">{d.debtor_count} khách đang nợ. Bán chịu ở màn Bán hàng thì khách tự vào đây.</p>
          </div>
          {d.debtor_count === 0 && none}
          {d.customers.length > 0 && (
            <table className="table table--pick">
              <thead><tr><th>Khách</th><th style={{ width: '27%' }}>Gần nhất</th><th className="num" style={{ width: '25%' }}>Còn nợ</th></tr></thead>
              <tbody>{d.customers.map((c) => (
                <tr key={c.customer_id} className={selected === c.customer_id ? 'picked' : ''}>
                  <th scope="row" className="tight"><button type="button" className="row-btn" aria-pressed={selected === c.customer_id} onClick={() => open(c.customer_id)}>{c.name}</button></th>
                  <td className="muted">{latest(c)}</td><td className="num"><Balance c={c} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </>}</Loaded>
      </div>
      <aside className="split__side">{selected && <Receipt><CustomerDebt key={selected} id={selected} /></Receipt>}</aside>
    </main>
  )
}

/** Trả dư thì nói rõ là trả dư, không hiện số nợ âm (FR-36). */
function Balance({ c }) {
  if (c.debt > 0) return <span className="money">{formatMoney(c.debt)}</span>
  return <span className="muted">{c.overpaid > 0 ? `Trả dư ${formatMoney(c.overpaid)}` : 'Đã trả hết'}</span>
}
