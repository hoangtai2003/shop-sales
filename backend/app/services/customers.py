"""Khách hàng: gợi ý, số còn nợ, tạo khách khi ghi nợ (BR-13)."""
from app import db
from app.errors import not_found
from app.utils import text

SUGGESTIONS = 8
BALANCE = "greatest(balance, 0) AS debt, greatest(-balance, 0) AS overpaid"   # trả dư không hiện thành nợ âm (FR-36)


def suggest(q: str) -> list[dict]:
    with db.read() as cx:
        return cx.execute(
            f"SELECT c.id, c.name, {BALANCE} FROM customers c JOIN customer_debts d ON d.customer_id = c.id "
            "WHERE c.name_search LIKE %s ORDER BY c.name_key LIKE %s DESC, balance DESC, c.name_search LIMIT %s",
            (text.like(text.search(q)), text.like(text.key(q)), SUGGESTIONS)).fetchall()


def balance(cx, customer_id: int) -> dict:
    row = cx.execute(f"SELECT customer_id, name, {BALANCE} FROM customer_debts WHERE customer_id = %s", (customer_id,)).fetchone()
    if not row:
        raise not_found()
    return row


def find_or_create(cx, name: str | None) -> int | None:
    if name is None:
        return None
    find, key = "SELECT id FROM customers WHERE name_key = %s", text.key(name)
    customer = cx.execute(find, (key,)).fetchone()
    if not customer:
        cx.execute("INSERT INTO customers (name, name_key, name_search) VALUES (%s, %s, %s) ON CONFLICT (name_key) DO NOTHING",
                   (name, key, text.search(name)))
        customer = cx.execute(find, (key,)).fetchone()
    return customer["id"]
