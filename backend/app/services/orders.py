"""Bán hàng và Sổ đơn: lưu, sửa, tìm, hủy, khôi phục đơn."""
import datetime as dt
import re

from app import db
from app.errors import ApiError, invalid, not_found
from app.schemas import MAX_MONEY
from app.schemas.orders import MAX_QUANTITY, OrderCreate, OrderEdit
from app.services import audit, customers, products
from app.utils import dates, text

ALL_DAYS_LIMIT = 50


# ---- Kiểm tra dữ liệu gửi lên ----

def check_lines(body: OrderEdit) -> list[dict]:
    if not body.items:
        raise invalid("Đơn chưa có sản phẩm nào.", "ORDER_EMPTY")
    lines = []
    for item in body.items:
        name = text.clean_name(item.product_name)
        if not name:
            raise invalid("Ghi tên sản phẩm trước khi lưu.", "PRODUCT_NAME_REQUIRED")
        if item.sale_price is None or not 0 < item.sale_price <= MAX_MONEY:
            raise invalid(f"Xem lại giá của {name}.", "INVALID_PRICE")
        quantity = 1 if item.quantity is None else item.quantity
        if not 0 < quantity <= MAX_QUANTITY:
            raise invalid(f"Xem lại số lượng của {name}.", "INVALID_QUANTITY")
        lines.append({"name": name, "key": text.key(name), "quantity": quantity,
                      "sale_price": item.sale_price, "category": item.category})
    return lines


def check_payment(body: OrderEdit, total: int) -> dict:
    """Số tiền đã trả của đơn trả đủ do máy chủ tự tính; chỉ đơn ghi nợ mới đọc paid_amount."""
    if body.payment_method != "credit":
        return {"payment_method": body.payment_method, "paid_amount": total, "prepaid_method": None, "customer_name": None}
    customer = text.clean_name(body.customer_name)
    if not customer:
        raise invalid("Ghi tên khách để ghi nợ.", "CUSTOMER_REQUIRED")
    paid = body.paid_amount or 0
    if paid < 0:
        raise invalid("Xem lại số tiền trả trước.")
    if paid >= total:
        raise invalid("Khách trả đủ rồi, hãy chọn Tiền mặt.", "PREPAID_TOO_HIGH")
    if paid and not body.prepaid_method:
        raise invalid("Chọn khách trả trước bằng tiền mặt hay chuyển khoản.", "PREPAID_METHOD_REQUIRED")
    return {"payment_method": "credit", "paid_amount": paid,
            "prepaid_method": body.prepaid_method if paid else None, "customer_name": customer}


# ---- Ghi dữ liệu ----

def insert_lines(cx, order_id: int, lines: list[dict], sold: dict[str, dict]) -> None:
    with cx.cursor() as cur:
        cur.executemany(
            "INSERT INTO order_items (order_id, line_no, product_id, product_name, quantity, sale_price, cost_price) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            [(order_id, n, sold[line["key"]]["id"], line["name"], line["quantity"], line["sale_price"],
              sold[line["key"]]["cost_price"]) for n, line in enumerate(lines, 1)])


def order_detail(cx, order_code: str) -> dict:
    """Không trả giá gốc (FR-39). editable cho biết có hiện nút Sửa không (FR-16)."""
    order = cx.execute(
        "SELECT o.id, order_code, sold_at, sold_date, payment_method, total_amount, paid_amount, prepaid_method, debt_amount, "
        "c.name AS customer_name, cancelled_at, cancelled_at IS NULL AND sold_date = current_date AS editable "
        "FROM orders o LEFT JOIN customers c ON c.id = customer_id WHERE order_code = %s", (order_code,)).fetchone()
    if not order:
        raise not_found()
    edit = cx.execute("SELECT logged_at, (old_values->>'total_amount')::bigint AS total FROM audit_logs "
                      "WHERE table_name = 'orders' AND record_id = %s AND action = 'update' ORDER BY id DESC LIMIT 1", (order["id"],)).fetchone()
    order |= {"edited_at": edit and edit["logged_at"], "previous_total": edit and edit["total"]}
    order["items"] = cx.execute(
        "SELECT i.product_name, i.quantity, i.sale_price, i.quantity * i.sale_price AS amount, p.category "
        "FROM order_items i JOIN products p ON p.id = product_id WHERE order_id = %s ORDER BY line_no", (order.pop("id"),)).fetchall()
    return order


def create(body: OrderCreate) -> tuple[dict, bool]:
    """Trả về đơn và có phải đơn mới không; gửi lại cùng idempotency_key thì nhận đơn đã lưu (NFR-03)."""
    lines = check_lines(body)
    total = sum(line["quantity"] * line["sale_price"] for line in lines)
    payment = check_payment(body, total)

    def save(cx):
        db.lock_key(cx, body.idempotency_key)
        saved = cx.execute("SELECT order_code FROM orders WHERE idempotency_key = %s", (body.idempotency_key,)).fetchone()
        if saved:
            return order_detail(cx, saved["order_code"]), False
        sold = products.lock_for_sale(cx, lines)
        customer_id = customers.find_or_create(cx, payment["customer_name"])
        counter = cx.execute(
            "INSERT INTO order_counters VALUES (current_date, 1) ON CONFLICT (business_date) "
            "DO UPDATE SET last_number = order_counters.last_number + 1 RETURNING business_date, last_number").fetchone()
        code = f"DH{counter['business_date']:%y%m%d}-{counter['last_number']:03d}"
        order_id = cx.execute(
            "INSERT INTO orders (order_code, idempotency_key, payment_method, total_amount, paid_amount, prepaid_method, customer_id) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id",
            (code, body.idempotency_key, payment["payment_method"], total, payment["paid_amount"], payment["prepaid_method"],
             customer_id)).fetchone()["id"]
        insert_lines(cx, order_id, lines, sold)
        return order_detail(cx, code), True

    return db.write(save)


def edit(order_code: str, body: OrderEdit) -> dict:
    """BR-15: chỉ đơn hôm nay và chưa hủy. Giữ mã, giờ bán và giá gốc đã chốt; ghi lại toàn bộ phần còn lại."""
    lines = check_lines(body)
    total = sum(line["quantity"] * line["sale_price"] for line in lines)
    payment = check_payment(body, total)

    def snapshot(cx, order_id):
        values = cx.execute("SELECT total_amount, payment_method, paid_amount, prepaid_method, customer_id FROM orders WHERE id = %s",
                            (order_id,)).fetchone()
        values["items"] = cx.execute("SELECT product_id, product_name, quantity, sale_price FROM order_items WHERE order_id = %s ORDER BY line_no",
                                     (order_id,)).fetchall()
        return values

    def save(cx):
        order = lock_order(cx, order_code)
        if not order["is_today"]:
            raise ApiError(409, "ORDER_NOT_EDITABLE", "Chỉ sửa được đơn của hôm nay. Đơn ngày trước thì hủy.")
        if order["cancelled_at"]:
            raise ApiError(409, "ORDER_CANCELLED", "Đơn này đã hủy ở máy khác.")
        order_id = order["id"]
        old = snapshot(cx, order_id)
        # Khóa sản phẩm TRƯỚC rồi mới đọc giá gốc đã chốt, để không bỏ sót giá vừa được tính bù (BR-10)
        sold = products.lock_for_sale(cx, lines)
        frozen = {r["product_id"]: r["cost_price"] for r in
                  cx.execute("SELECT product_id, cost_price FROM order_items WHERE order_id = %s", (order_id,))}
        sold = {k: {"id": p["id"], "cost_price": frozen.get(p["id"], p["cost_price"])} for k, p in sold.items()}
        customer_id = customers.find_or_create(cx, payment["customer_name"])
        cx.execute("DELETE FROM order_items WHERE order_id = %s", (order_id,))
        cx.execute("UPDATE orders SET total_amount = %s, payment_method = %s, paid_amount = %s, prepaid_method = %s, customer_id = %s WHERE id = %s",
                   (total, payment["payment_method"], payment["paid_amount"], payment["prepaid_method"], customer_id, order_id))
        insert_lines(cx, order_id, lines, sold)
        audit.record(cx, "orders", order_id, "update", old, snapshot(cx, order_id))
        return order_detail(cx, order["order_code"])

    return db.write(save)


# ---- Hủy và khôi phục (FR-31): kể cả đơn ngày trước ----

def lock_order(cx, order_code: str) -> dict:
    order = cx.execute("SELECT id, order_code, cancelled_at, sold_date = current_date AS is_today FROM orders "
                       "WHERE order_code = %s FOR UPDATE", (text.clean(order_code).upper(),)).fetchone()
    if not order:
        raise not_found()
    return order


def set_cancelled(cx, order: dict, action: str, value: str) -> dict:
    new = cx.execute(f"UPDATE orders SET cancelled_at = {value} WHERE id = %s RETURNING cancelled_at", (order["id"],)).fetchone()
    audit.record(cx, "orders", order["id"], action, {"cancelled_at": order["cancelled_at"]}, new)
    return order_detail(cx, order["order_code"])


def cancel(order_code: str) -> dict:
    def save(cx):
        order = lock_order(cx, order_code)
        if order["cancelled_at"]:
            raise ApiError(409, "ORDER_CANCELLED", "Đơn này đã hủy ở máy khác.")
        return set_cancelled(cx, order, "cancel", "now()")
    return db.write(save)


def restore(order_code: str) -> dict:
    def save(cx):
        order = lock_order(cx, order_code)
        if not order["cancelled_at"]:   # máy khác đã khôi phục rồi: kết quả vẫn đúng ý người bấm
            return order_detail(cx, order["order_code"])
        return set_cancelled(cx, order, "restore", "NULL")
    return db.write(save)


# ---- Sổ đơn ----

# Tên lúc bán, bỏ dấu ngay trong SQL. Chỉ tính cho dòng có tên khác tên hiện nay (sản phẩm đã đổi tên hoặc gộp).
OLD_NAME_SEARCH = r"lower(translate(regexp_replace(normalize(i.product_name, NFD), '[\u0300-\u036f]', '', 'g'), 'đĐ', 'dd'))"


def search_condition(q: str, day: dt.date | None) -> tuple[str, dict]:
    """FR-28. day là ngày đang xem; None khi tìm mọi ngày, lúc đó không tìm theo số thứ tự."""
    words = text.search(q)
    params = {"text": text.like(words)}
    parts = [
        "o.id IN (SELECT i.order_id FROM order_items i JOIN products p ON p.id = i.product_id WHERE p.name_search LIKE %(text)s "
        f"OR (i.product_name <> p.name AND {OLD_NAME_SEARCH} LIKE %(text)s))",
        "o.customer_id IN (SELECT id FROM customers WHERE name_search LIKE %(text)s)",
    ]
    if words.startswith("dh") or "-" in words:
        parts.append("o.order_code LIKE %(code)s")
        params["code"] = text.like(words.upper())
    if amount := re.fullmatch(r"(\d{1,12}|\d{1,3}(?:[.,]\d{3}){1,4})(k?)", words):
        params["amount"] = int(re.sub(r"\D", "", amount[1])) * (1000 if amount[2] else 1)
        parts.append("o.total_amount = %(amount)s")
    if day and re.fullmatch(r"\d{1,6}", words):
        params["number"] = f"DH{day:%y%m%d}-{int(words):03d}"
        parts.append("o.order_code = %(number)s")
    return "(" + " OR ".join(parts) + ")", params


def search(date: dt.date | None, q: str, filter: str | None, all_days: bool) -> dict:
    """Lọc theo cách trả thì không gồm đơn đã hủy, để tổng khớp với tiền đã thu."""
    with db.read() as cx:
        today = dates.today(cx)
        day = date or today
        if day > today:
            raise invalid("Ngày xem không được sau hôm nay.", "INVALID_DATE")
        where, params = [], {"day": day, "filter": filter, "limit": ALL_DAYS_LIMIT + 1 if all_days else None}
        if not all_days:
            where.append("o.sold_date = %(day)s")
        if filter == "cancelled":
            where.append("o.cancelled_at IS NOT NULL")
        elif filter:
            where.append("o.cancelled_at IS NULL AND o.payment_method = %(filter)s")
        if text.clean(q):
            condition, extra = search_condition(q, None if all_days else day)
            where.append(condition)
            params |= extra
        orders = cx.execute(
            "SELECT o.order_code, o.sold_at, o.sold_date, o.payment_method, o.total_amount, o.debt_amount, c.name AS customer_name, "
            "o.cancelled_at, (SELECT COALESCE(jsonb_agg(jsonb_build_object('product_name', product_name, 'quantity', quantity) ORDER BY line_no), '[]') "
            "FROM order_items WHERE order_id = o.id) AS items FROM orders o LEFT JOIN customers c ON c.id = o.customer_id "
            f"WHERE {' AND '.join(where) or 'true'} ORDER BY o.sold_date DESC, o.id DESC LIMIT %(limit)s", params).fetchall()
        total = None if all_days else cx.execute("SELECT revenue FROM daily_totals WHERE business_date = %s", (day,)).fetchone()
    has_more = all_days and len(orders) > ALL_DAYS_LIMIT
    return {"date": None if all_days else day, "revenue": None if all_days else (total["revenue"] if total else 0),
            "orders": orders[:ALL_DAYS_LIMIT] if all_days else orders, "has_more": has_more}


def get(order_code: str) -> dict:
    with db.read() as cx:
        return order_detail(cx, text.clean(order_code).upper())
