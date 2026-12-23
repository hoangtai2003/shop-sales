import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Choice } from '../../components/Choice.jsx'
import { CrossIcon } from '../../components/Icons.jsx'
import { NumberPad, pressKey } from '../../components/NumberPad.jsx'
import { ErrorNote } from '../../components/Status.jsx'
import { formatMoney, MAX_AMOUNT, MAX_PRICE } from '../../utils/money.js'
import { MAX_NAME, MAX_QUANTITY, METHODS, PREPAID_METHODS, quickAmounts } from './order.js'
import { CustomerChips, ProductChips, SavedNote } from './parts.jsx'

const closeKeyboard = (e) => {
  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur()
}

export function SellMobile(props) {
  return props.paying ? <PayStep {...props} /> : <LinesStep {...props} />
}

function LinesStep({ draft, change, pay, refs, addLine, remindName, title, saved, ...props }) {
  const [quantityMode, setQuantityMode] = useState(false)
  const navigate = useNavigate()
  const add = () => {
    const ok = addLine()
    if (ok) setQuantityMode(false)
    return ok
  }
  const onKey = (key) => {
    if (key === 'switch') setQuantityMode(!quantityMode)
    else if (!quantityMode) change((d) => ({ price: pressKey(d.price, key, MAX_PRICE) }))
    else if (key === 'back' && !draft.quantity) setQuantityMode(false)
    else change((d) => ({ quantity: pressKey(d.quantity, key, MAX_QUANTITY) }))
  }
  const empty = !draft.lines.length && !saved

  return (
    <main className="page m-sell">
      <div className="m-sell__top">
        <div className="m-bar">
          <h1 className="title">{title}</h1>
          {draft.code ? <button type="button" className="link" onClick={props.onLeaveEdit}>Thôi sửa</button>
            : draft.lines.length > 0 && <button type="button" className="link link--bad" onClick={props.clearAll}>Xóa hết</button>}
        </div>
        <div className="m-sell__lines">
          {draft.lines.map((l, n) => (
            <div key={n} className="m-line">
              <div className="grow"><div className="strong ellipsis">{l.name}</div><div className="small">{l.quantity} × {formatMoney(l.price)}</div></div>
              <div className="money">{formatMoney(l.quantity * l.price)}</div>
              <button type="button" className="icon-btn" aria-label={`Bỏ ${l.name}`}
                onClick={() => change((d) => ({ lines: d.lines.filter((_, i) => i !== n) }))}><CrossIcon /></button>
            </div>
          ))}
          {saved && <SavedNote saved={saved} onEdit={props.onEditSaved} />}
          {empty && <p className="m-sell__empty">Ghi tên sản phẩm, bấm giá rồi bấm Thêm. Khách chỉ mua một sản phẩm thì bấm Tính tiền luôn.</p>}
        </div>
      </div>

      <div className="m-keys">
        <div className="m-display">
          <label htmlFor="ten" className={remindName ? 'm-display__remind' : 'hidden'}>{remindName ? 'Ghi tên sản phẩm để thêm' : 'Tên sản phẩm'}</label>
          <input id="ten" ref={refs.name} className="field" type="text" autoComplete="off" enterKeyHint="done" maxLength={MAX_NAME}
            placeholder="Tên sản phẩm" aria-invalid={remindName} value={draft.name} onKeyDown={closeKeyboard}
            onChange={(e) => change({ name: e.target.value })} />
          <div className="m-display__numbers" aria-live="polite">
            <span className={quantityMode ? 'good' : 'dim'}>{draft.quantity || (quantityMode ? '…' : 1)} ×</span>
            <span className={draft.price ? '' : 'dim'}>{formatMoney(Number(draft.price))}</span>
          </div>
        </div>
        <ProductChips draft={draft} change={change} onPick={() => document.activeElement?.blur()} />
        <NumberPad onKey={onKey} onAdd={add} switched={quantityMode} />
        <button type="button" className="btn btn--total"
          onClick={() => { if (add() && pay.total) navigate({ search: window.location.search }, { state: { pay: true } }) }}>
          <span>Tính tiền</span><span>{formatMoney(pay.total)} đ</span>
        </button>
      </div>
    </main>
  )
}

function PayStep({ draft, change, pay, refs, save, saving, saveLabel, notSaved, chooseMethod }) {
  const navigate = useNavigate()
  const credit = draft.method === 'credit'
  const back = () => navigate({ search: window.location.search }, { replace: true })
  return (
    <main className="page m-pay">
      <fieldset className="m-pay__body" disabled={saving}>
        <div className="row-between">
          <button type="button" className="link link--plain" onClick={back}>Quay lại đơn</button>
          <span>{draft.lines.length} sản phẩm</span>
        </div>
        <div className="card card--round stack stack--tight">
          <div className="row-between"><h1 className="card__label">Khách phải trả</h1><span className="amount">{formatMoney(pay.total)}</span></div>
          {draft.method === 'transfer' ? <p className="ruled">Xem tiền đã về tài khoản chưa, rồi bấm Lưu đơn.</p> : <>
            {credit && <>
              <label htmlFor="khach" className="hidden">Tên khách nợ</label>
              <input id="khach" ref={refs.customer} className="field" autoComplete="off" enterKeyHint="done" placeholder="Tên khách nợ" maxLength={MAX_NAME}
                value={draft.customer} onKeyDown={closeKeyboard} onChange={(e) => change({ customer: e.target.value })} />
            </>}
            <div className="row-between">
              <span className="strong">{credit ? 'Khách trả trước' : 'Khách đưa'}</span>
              <span className="amount">{pay.given ? formatMoney(pay.given) : credit ? '0' : 'Vừa đủ'}</span>
            </div>
            {credit && pay.given > 0 && (
              <Choice label="Khách trả trước bằng" tone="soft" className="choice--fill" options={PREPAID_METHODS}
                value={draft.prepaidMethod} onChange={(prepaidMethod) => change({ prepaidMethod })} />
            )}
            <div role="status" className={`ruled ${pay.short ? 'bad' : 'good'}`}>
              <div className="strong">{pay.label}</div><div className="huge">{formatMoney(pay.amount)}</div>
            </div>
          </>}
        </div>
        <Choice label="Cách trả" className="choice--fill" options={METHODS} value={draft.method} onChange={chooseMethod} />
        <div className="m-pay__keys">
          {draft.method === 'cash' && (
            <div className="quick quick--four">
              <button type="button" className="chip chip--money" onClick={() => change({ received: '' })}>Vừa đủ</button>
              {quickAmounts(pay.total).map((v) => (
                <button key={v} type="button" className="chip chip--money" onClick={() => change({ received: String(v) })}>{formatMoney(v)}</button>
              ))}
            </div>
          )}
          {credit && <CustomerChips className="choice choice--scroll" customer={draft.customer} onPick={(customer) => change({ customer })} />}
          {draft.method !== 'transfer' && <NumberPad onKey={(key) => change((d) => ({ received: pressKey(d.received, key, MAX_AMOUNT) }))} />}
        </div>
      </fieldset>
      {notSaved && <ErrorNote>{notSaved}</ErrorNote>}
      <button type="button" className="btn btn--save" disabled={saving || !!pay.blocked} onClick={save}>{saveLabel}</button>
    </main>
  )
}
