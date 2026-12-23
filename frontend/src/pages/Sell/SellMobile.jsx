import { useNavigate } from 'react-router-dom'
import { Choice } from '../../components/Choice.jsx'
import { Huge } from '../../components/Huge.jsx'
import { CrossIcon, MinusIcon, PlusIcon } from '../../components/Icons.jsx'
import { NumberPad, pressKey } from '../../components/NumberPad.jsx'
import { Cut, Receipt, ReceiptLines } from '../../components/Receipt.jsx'
import { ErrorNote } from '../../components/Status.jsx'
import { formatMoney, MAX_AMOUNT, MAX_PRICE } from '../../utils/money.js'
import { MAX_NAME, MAX_QUANTITY, METHODS, PREPAID_METHODS, quickAmounts, receipt } from './order.js'
import { CustomerChips, ProductChips, SavedNote } from './parts.jsx'

const closeKeyboard = (e) => {
  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur()
}

export function SellMobile(props) {
  return props.paying ? <PayStep {...props} /> : <LinesStep {...props} />
}

function LinesStep({ draft, change, pay, refs, addLine, remindName, title, saved, ...props }) {
  const navigate = useNavigate()
  const quantity = Number(draft.quantity) || 1
  const step = (by) => change((d) => ({ quantity: String(Math.min(MAX_QUANTITY, Math.max(1, (Number(d.quantity) || 1) + by))) }))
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
        <ProductChips draft={draft} change={change} onPick={() => document.activeElement?.blur()} />
        <div className="m-entry">
          <div className="m-display">
            <label htmlFor="ten" className={remindName ? 'm-display__remind' : 'hidden'}>{remindName ? 'Ghi tên sản phẩm để thêm' : 'Tên sản phẩm'}</label>
            <input id="ten" ref={refs.name} className="field" type="text" autoComplete="off" enterKeyHint="done" maxLength={MAX_NAME}
              placeholder="Tên sản phẩm" aria-invalid={remindName} value={draft.name} onKeyDown={closeKeyboard}
              onChange={(e) => change({ name: e.target.value })} />
            <div className="m-display__numbers">
              <div>
                <label htmlFor="so-luong" className="m-display__label">Số lượng</label>
                <div className="stepper">
                  <button type="button" aria-label="Bớt một" disabled={quantity <= 1} onClick={() => step(-1)}><MinusIcon /></button>
                  <input id="so-luong" type="text" inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder="1"
                    value={draft.quantity} onKeyDown={closeKeyboard}
                    onChange={(e) => change({ quantity: e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 3) })} />
                  <button type="button" aria-label="Thêm một" disabled={quantity >= MAX_QUANTITY} onClick={() => step(1)}><PlusIcon /></button>
                </div>
              </div>
              <div className="m-display__price" aria-live="polite">
                <div className="m-display__label">Giá</div>
                <div className={`m-display__amount ${draft.price ? '' : 'dim'}`}>{formatMoney(Number(draft.price))}</div>
              </div>
            </div>
          </div>
          <NumberPad onKey={(key) => change((d) => ({ price: pressKey(d.price, key, MAX_PRICE) }))} onAdd={addLine} />
        </div>
        <button type="button" className="btn btn--total"
          onClick={() => { if (addLine() && pay.total) navigate({ search: window.location.search }, { state: { pay: true } }) }}>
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
        <Receipt>
          {/* Ghi nợ cần thêm ô nhập nên bớt phần liệt kê, để bàn phím số không bị đẩy xuống */}
          {!credit && <><ReceiptLines {...receipt(draft, 3)} /><Cut /></>}
          <div className="receipt__row"><h1 className="receipt__label">Phải trả</h1><Huge value={pay.total} largest={21} /></div>
          {draft.method === 'transfer' ? <><Cut /><p>Xem tiền đã về tài khoản chưa, rồi bấm Lưu đơn.</p></> : <>
            {credit && (
              <div className="receipt__row receipt__row--field">
                <label htmlFor="khach">Khách nợ</label>
                <input id="khach" ref={refs.customer} className="field" autoComplete="off" enterKeyHint="done" placeholder="Tên khách nợ" maxLength={MAX_NAME}
                  value={draft.customer} onKeyDown={closeKeyboard} onChange={(e) => change({ customer: e.target.value })} />
              </div>
            )}
            <div className="receipt__row">
              <span className="strong">{credit ? 'Trả trước' : 'Khách đưa'}</span>
              <span className="amount">{pay.given ? formatMoney(pay.given) : credit ? '0' : 'Vừa đủ'}</span>
            </div>
            {credit && pay.given > 0 && (
              <Choice label="Khách trả trước bằng" tone="soft" className="choice--fill" options={PREPAID_METHODS}
                value={draft.prepaidMethod} onChange={(prepaidMethod) => change({ prepaidMethod })} />
            )}
            <Cut />
            <div role="status" className={`receipt__row ${pay.short ? 'bad' : 'good'}`}>
              <span className="receipt__result">{pay.label}</span><Huge value={pay.amount} largest={32} />
            </div>
          </>}
        </Receipt>
        <Choice label="Cách trả" className="choice--fill choice--track" options={METHODS} value={draft.method} onChange={chooseMethod} />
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
