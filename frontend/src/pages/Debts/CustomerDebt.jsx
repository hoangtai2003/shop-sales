import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ApiError, api } from '../../api/client.js'
import { Choice } from '../../components/Choice.jsx'
import { Huge } from '../../components/Huge.jsx'
import { MoneyInput } from '../../components/MoneyInput.jsx'
import { Cut } from '../../components/Receipt.jsx'
import { ErrorNote, Loaded } from '../../components/Status.jsx'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { reloadAll, useToday } from '../../hooks/useVersion.js'
import { dateOf, shortDate, timeOf } from '../../utils/dates.js'
import { formatMoney, MAX_AMOUNT } from '../../utils/money.js'
import { newKey } from '../../utils/uuid.js'

const PAID_BY = [{ value: 'cash', label: 'Tiền mặt' }, { value: 'transfer', label: 'Chuyển khoản' }]

export function CustomerDebt({ id }) {
  const query = useQuery({ queryKey: ['debts', 'customer', id], queryFn: ({ signal }) => api.debt(id, signal) })
  return <Loaded query={query}>{(c) => <>
    <h2 className="receipt__title">{c.name}</h2>
    <div className="receipt__row">
      <span className="receipt__result">{c.overpaid > 0 ? 'Khách trả dư' : 'Còn nợ'}</span><Huge value={c.overpaid || c.debt} largest={34} />
    </div>
    <Cut />
    <CollectForm c={c} />
    <History items={c.history} />
  </>}</Loaded>
}

function CollectForm({ c }) {
  const client = useQueryClient()
  const [amount, setAmount] = useState('')
  const isDesktop = useIsDesktop()
  const [method, setMethod] = useState('cash')
  const key = useRef(newKey())
  const value = Number(amount)
  const tooMuch = value > c.debt

  const collect = useMutation({
    mutationFn: async () => {
      const { data } = await api.createPayment({ idempotency_key: key.current, customer_id: c.customer_id, amount: value, payment_method: method })
      key.current = newKey()
      if (data.amount !== value || data.payment_method !== method) {
        // Lần trước đã ghi nhưng mất mạng nên không thấy trả lời, sau đó số tiền được sửa lại
        throw new ApiError(409, { code: 'SAVED_BEFORE', message: `Lần bấm trước đã thu ${formatMoney(data.amount)}. Xem lại số còn nợ trước khi thu tiếp.` })
      }
    },
    onSuccess: () => setAmount(''),
    onSettled: () => reloadAll(client),
  })
  if (!c.debt) return null
  const lost = collect.error?.status === 0

  return (
    <form className="collect" onSubmit={(e) => { e.preventDefault(); if (value && !tooMuch && !collect.isPending) collect.mutate() }}>
      <fieldset className="stack stack--tight" disabled={collect.isPending}>
        <div className="collect__amount">
          <label htmlFor="thu" className="strong">Khách trả</label>
          <MoneyInput id="thu" className={`field--number ${isDesktop ? 'field--box' : ''}`} max={MAX_AMOUNT} placeholder="0" value={amount} aria-describedby="thu-loi" aria-invalid={tooMuch}
            onChange={(v) => { setAmount(v); if (!lost) collect.reset() }} />
          <button type="button" className="btn btn--soft" onClick={() => setAmount(String(c.debt))}>Trả hết</button>
        </div>
        <Choice label="Khách trả bằng" tone="soft" className="choice--fill" options={PAID_BY} value={method} onChange={setMethod} />
      </fieldset>
      <div id="thu-loi">{lost ? <ErrorNote>Chưa thu được. Kiểm tra mạng rồi bấm Thử lại.</ErrorNote> : <ErrorNote error={collect.error} />}</div>
      <button type="submit" className="btn btn--submit" disabled={!value || tooMuch || collect.isPending}>
        {collect.isPending ? 'Đang thu…' : tooMuch ? 'Nhiều hơn số còn nợ' : lost ? 'Thử lại' : 'Thu nợ'}
      </button>
    </form>
  )
}

function History({ items }) {
  const client = useQueryClient()
  const today = useToday()
  const undo = useMutation({ mutationFn: api.cancelPayment, onSettled: () => reloadAll(client) })
  const when = (at) => (dateOf(at) === today ? timeOf(at) : shortDate(dateOf(at)))
  return (
    <div className="history">
      <ErrorNote error={undo.error} />
      {items.map((e) => {
        const payment = e.type === 'payment'
        const amount = payment ? e.amount : e.debt_amount
        const label = payment ? (e.payment_method === 'transfer' ? 'Trả chuyển khoản' : 'Trả tiền mặt') : 'Mua chịu'
        return (
          <div key={payment ? `p${e.id}` : e.order_code} className="m-row">
            <span className="grow">
              <span className="strong block">{label}{e.cancelled_at && <span className="bad">{payment ? ' (đã bỏ)' : ' (đã hủy)'}</span>}</span>
              <span className="small">{when(e.at)}{!payment && `, ${e.order_code}`}</span>
            </span>
            {e.cancellable && (
              <button type="button" className="link link--bad" disabled={undo.isPending} aria-label={`Bỏ lần thu ${formatMoney(amount)} lúc ${timeOf(e.at)}`}
                onClick={() => undo.mutate(e.id)}>{undo.isPending && undo.variables === e.id ? 'Đang bỏ…' : 'Bỏ'}</button>
            )}
            <span className={`money ${e.cancelled_at ? 'struck' : payment ? 'good' : ''}`}>{payment ? '−' : '+'}{formatMoney(amount)}</span>
          </div>
        )
      })}
    </div>
  )
}
