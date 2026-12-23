import { useQueryClient } from '@tanstack/react-query'
import { Choice } from '../../components/Choice.jsx'
import { Huge } from '../../components/Huge.jsx'
import { CrossIcon } from '../../components/Icons.jsx'
import { MoneyInput } from '../../components/MoneyInput.jsx'
import { Cut, Receipt, ReceiptLines } from '../../components/Receipt.jsx'
import { ErrorNote } from '../../components/Status.jsx'
import { formatMoney, MAX_AMOUNT } from '../../utils/money.js'
import { nameKey } from '../../utils/text.js'
import { MAX_NAME, METHODS, PREPAID_METHODS, quickAmounts, receipt } from './order.js'
import { CustomerChips, ProductChips, SavedNote } from './parts.jsx'
import { findByName } from './suggestions.js'

// Bộ gõ tiếng Việt dùng Enter để chốt chữ, lúc đó không được coi là bấm Enter
const ignoreComposing = (e) => {
  if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
}

export function SellDesktop(props) {
  const { draft, change, pay, refs, focus, addLine, save, saving, notSaved, remindName, saveLabel, title, saved } = props
  const client = useQueryClient()
  const credit = draft.method === 'credit'

  const enterName = (e) => {
    ignoreComposing(e)
    if (e.key !== 'Enter' || e.defaultPrevented || !draft.name.trim()) return
    e.preventDefault()
    focus('quantity')
    if (draft.price) return
    const typed = draft.name
    findByName(client, typed).then((p) => p && change((d) =>
      // Trong lúc chờ, người bán có thể đã tự gõ giá hoặc đổi tên
      d.price || nameKey(d.name) !== nameKey(typed) ? {} : { name: p.name, price: String(p.sale_price), category: p.category }))
  }

  /** Enter ở số lượng hoặc giá thì thêm; ô tên trống thì sang phần tính tiền (FR-08). */
  const submitLine = (e) => {
    e.preventDefault()
    if (draft.price) {
      if (addLine()) focus('name')
    } else if (draft.name.trim()) focus('price')
    else if (draft.lines.length && credit && !draft.customer.trim()) focus('customer')
    else if (draft.lines.length && draft.method !== 'transfer') focus('received')
    else focus('name')
  }

  return (
    <main className="page sell">
      <fieldset className="sell__left" disabled={saving}>
        <div className="sell__entry">
          <form className="entry" onSubmit={submitLine} onKeyDown={ignoreComposing}>
            <div className="entry__row">
              <div className="entry__name">
                <label htmlFor="ten" className={remindName ? 'bad' : ''}>{remindName ? 'Ghi tên sản phẩm để thêm' : 'Tên sản phẩm'}</label>
                <input id="ten" ref={refs.name} className="field field--box" autoComplete="off" autoFocus maxLength={MAX_NAME}
                  placeholder="Ví dụ: Nồi inox 24" aria-invalid={remindName} value={draft.name}
                  onKeyDown={enterName} onChange={(e) => change({ name: e.target.value })} />
              </div>
              <div className="entry__quantity">
                <label htmlFor="sl">Số lượng</label>
                <input id="sl" ref={refs.quantity} className="field field--box field--number" inputMode="numeric" autoComplete="off" placeholder="1"
                  value={draft.quantity}
                  onChange={(e) => change({ quantity: e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 3) })} />
              </div>
              <div className="entry__price">
                <label htmlFor="gia">Giá</label>
                <MoneyInput id="gia" inputRef={refs.price} className="field--box field--number" placeholder="0" value={draft.price}
                  onChange={(price) => change({ price })} />
              </div>
              <button type="submit" className="btn btn--add">Thêm</button>
            </div>
            <Cut />
            <ProductChips draft={draft} change={change} onPick={() => focus('quantity')} labelled />
          </form>
        </div>

        <div className="sell__lines">
          <div className="row-between">
            <h1 className="title">{title}</h1>
            {draft.code ? <button type="button" className="link" onClick={props.onLeaveEdit}>Thôi sửa</button>
              : draft.lines.length > 0 && <button type="button" className="link link--bad" onClick={props.clearAll}>Xóa hết</button>}
          </div>
          {draft.lines.length > 0 && (
            <table className="table">
              <thead><tr><th style={{ width: '40%' }}>Sản phẩm</th><th className="num" style={{ width: '12%' }}>SL</th><th className="num" style={{ width: '18%' }}>Giá</th><th className="num" style={{ width: '20%' }}>Thành tiền</th><th className="num">Bỏ</th></tr></thead>
              <tbody>
                {draft.lines.map((l, n) => (
                  <tr key={n}>
                    <th scope="row">{l.name}</th><td className="num">{l.quantity}</td><td className="num">{formatMoney(l.price)}</td>
                    <td className="num money">{formatMoney(l.quantity * l.price)}</td>
                    <td className="num tight">
                      <button type="button" className="icon-btn" aria-label={`Bỏ ${l.name}`}
                        onClick={() => change((d) => ({ lines: d.lines.filter((_, i) => i !== n) }))}><CrossIcon /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {saved && <SavedNote saved={saved} onEdit={props.onEditSaved} />}
        </div>
      </fieldset>

      <form className="sell__pay" onKeyDown={ignoreComposing} onSubmit={(e) => { e.preventDefault(); save() }}>
        <fieldset className="stack" disabled={saving}>
          <Receipt>
            <ReceiptLines {...receipt(draft)} />
            <Cut />
            <div className="receipt__row"><h2 className="receipt__label">Phải trả</h2><Huge value={pay.total} largest={26} /></div>
            {draft.method === 'transfer' ? <><Cut /><p>Xem tiền đã về tài khoản chưa, rồi bấm Lưu đơn.</p></> : <>
              {credit && (
                <div className="receipt__row receipt__row--field">
                  <label htmlFor="khach">Khách nợ</label>
                  <input id="khach" ref={refs.customer} className="field field--box" autoComplete="off" placeholder="Ví dụ: Cô Lan" maxLength={MAX_NAME}
                    value={draft.customer} onChange={(e) => change({ customer: e.target.value })} />
                </div>
              )}
              <div className="receipt__row receipt__row--field">
                <label htmlFor="dua">{credit ? 'Trả trước' : 'Khách đưa'}</label>
                <MoneyInput id="dua" inputRef={refs.received} max={MAX_AMOUNT} className="field--box field--number" placeholder={credit ? '0' : 'Vừa đủ'}
                  value={draft.received} onChange={(received) => change({ received })} />
              </div>
              {credit && pay.given > 0 && (
                <Choice label="Khách trả trước bằng" tone="soft" className="choice--fill" options={PREPAID_METHODS}
                  value={draft.prepaidMethod} onChange={(prepaidMethod) => change({ prepaidMethod })} />
              )}
              <Cut />
              <div role="status" className={`receipt__row ${pay.short ? 'bad' : 'good'}`}>
                <span className="receipt__result">{pay.label}</span><Huge value={pay.amount} />
              </div>
            </>}
          </Receipt>
          <Choice label="Cách trả" className="choice--fill choice--track" options={METHODS} value={draft.method} onChange={props.chooseMethod} />
          {draft.method === 'cash' && pay.total > 0 && (
            <div className="quick">
              <button type="button" className="chip chip--money" onClick={() => change({ received: '' })}>Vừa đủ</button>
              {quickAmounts(pay.total).map((v) => (
                <button key={v} type="button" className="chip chip--money" onClick={() => change({ received: String(v) })}>{formatMoney(v)}</button>
              ))}
            </div>
          )}
          {credit && <CustomerChips className="stack stack--tight" customer={draft.customer}
            onPick={(customer) => { change({ customer }); focus('received') }} />}
        </fieldset>
        <div className="sell__save">
          {notSaved && <ErrorNote>{notSaved}</ErrorNote>}
          <button type="submit" className="btn btn--save" disabled={saving || !!pay.blocked}>{saveLabel}</button>
        </div>
      </form>
    </main>
  )
}
