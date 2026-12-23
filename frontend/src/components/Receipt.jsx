import { formatMoney } from '../utils/money.js'

/** Tờ hóa đơn: nền trắng, mép dưới răng cưa. */
export function Receipt({ children }) {
  return <div className="receipt"><div className="receipt__paper">{children}</div></div>
}

/** Đường nét đứt ngăn các phần. */
export const Cut = () => <div className="cut" />

/** Một dòng chữ bên trái, số tiền bên phải. */
export function MoneyRow({ label, value }) {
  return <div className="receipt__row"><span>{label}</span><span className="money">{formatMoney(value)}</span></div>
}

/** Các món trong đơn đang nhập; nhận kết quả của receipt() trong order.js. */
export function ReceiptLines({ shown, note }) {
  return (
    <div className="receipt__lines">
      {shown.map((l, n) => (
        <div key={n} className="receipt__row">
          <span>{l.name || 'Chưa ghi tên'}, {l.quantity}</span><span className="receipt__amount">{formatMoney(l.quantity * l.price)}</span>
        </div>
      ))}
      {note && <div>{note}</div>}
    </div>
  )
}
