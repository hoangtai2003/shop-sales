"""Sổ nợ: công nợ và thu nợ (BR-08)."""
from app import db
from app.errors import ApiError, invalid, money, not_found
from app.schemas.debts import DebtPaymentCreate
from app.services import audit, customers


def list_debtors() -> dict:
    with db.read() as cx:
        # Khách đã trả hết vẫn hiện; khách chỉ có đơn đã hủy thì không
        debtors = cx.execute(
            f"SELECT d.customer_id, d.name, {customers.BALANCE}, last.type AS last_type, last.at AS last_at FROM customer_debts d "
            "JOIN LATERAL (SELECT * FROM (SELECT 'order' AS type, sold_at AS at FROM orders WHERE customer_id = d.customer_id AND cancelled_at IS NULL "
            "UNION ALL SELECT 'payment', paid_at FROM debt_payments WHERE customer_id = d.customer_id AND cancelled_at IS NULL) e "
            "ORDER BY at DESC LIMIT 1) last ON true ORDER BY balance DESC, d.name").fetchall()
    # Không lấy phần trả dư của khách này trừ vào nợ của khách khác
    return {"total_debt": sum(c["debt"] for c in debtors), "debtor_count": sum(c["debt"] > 0 for c in debtors), "customers": debtors}


def history(customer_id: int) -> dict:
    """Lịch sử mới nhất trước, gồm cả đơn và lần thu đã hủy (có cancelled_at)."""
    with db.read() as cx:
        customer = customers.balance(cx, customer_id)
        orders = cx.execute("SELECT 'order' AS type, sold_at AS at, order_code, total_amount, paid_amount, debt_amount, cancelled_at "
                            "FROM orders WHERE customer_id = %s", (customer_id,)).fetchall()
        payments = cx.execute("SELECT 'payment' AS type, paid_at AS at, id, amount, payment_method, cancelled_at, "
                              "cancelled_at IS NULL AND paid_date = current_date AS cancellable "
                              "FROM debt_payments WHERE customer_id = %s", (customer_id,)).fetchall()
    return {**customer, "history": sorted(orders + payments, key=lambda e: e["at"], reverse=True)}


def payment_result(cx, payment_id: int) -> dict:
    payment = cx.execute("SELECT id, customer_id, amount, payment_method, paid_at, cancelled_at FROM debt_payments WHERE id = %s",
                         (payment_id,)).fetchone()
    return {**payment, **customers.balance(cx, payment["customer_id"])}


def collect(body: DebtPaymentCreate) -> tuple[dict, bool]:
    """Trả về lần thu và có phải lần mới không."""
    if body.amount <= 0:
        raise invalid("Số tiền thu phải lớn hơn 0.", "INVALID_AMOUNT")

    def save(cx):
        db.lock_key(cx, body.idempotency_key)
        saved = cx.execute("SELECT id FROM debt_payments WHERE idempotency_key = %s", (body.idempotency_key,)).fetchone()
        if saved:
            return payment_result(cx, saved["id"]), False
        # Khóa dòng khách rồi mới tính số còn nợ, nên hai máy không thu trùng khoản cuối (BR-08)
        cx.execute("SELECT 1 FROM customers WHERE id = %s FOR UPDATE", (body.customer_id,))
        debt = customers.balance(cx, body.customer_id)["debt"]
        if body.amount > debt:
            message = f"Khách chỉ còn nợ {money(debt)}, không thu được {money(body.amount)}." if debt else "Khách này không còn nợ."
            raise ApiError(409, "PAYMENT_EXCEEDS_DEBT", message, debt=debt)
        payment_id = cx.execute("INSERT INTO debt_payments (idempotency_key, customer_id, amount, payment_method) VALUES (%s, %s, %s, %s) RETURNING id",
                                (body.idempotency_key, body.customer_id, body.amount, body.payment_method)).fetchone()["id"]
        return payment_result(cx, payment_id), True

    return db.write(save)


def cancel_payment(payment_id: int) -> dict:
    """FR-35: chỉ trong ngày."""
    def save(cx):
        payment = cx.execute("SELECT cancelled_at, paid_date = current_date AS is_today FROM debt_payments WHERE id = %s FOR UPDATE",
                             (payment_id,)).fetchone()
        if not payment:
            raise not_found()
        if payment["cancelled_at"]:
            raise ApiError(409, "PAYMENT_CANCELLED", "Lần thu này đã bỏ ở máy khác.")
        if not payment["is_today"]:
            raise ApiError(409, "PAYMENT_NOT_CANCELLABLE", "Chỉ bỏ được lần thu của hôm nay.")
        new = cx.execute("UPDATE debt_payments SET cancelled_at = now() WHERE id = %s RETURNING cancelled_at", (payment_id,)).fetchone()
        audit.record(cx, "debt_payments", payment_id, "cancel", {"cancelled_at": None}, new)
        return payment_result(cx, payment_id)
    return db.write(save)
