"""Chèn SQL và ký tự đặc biệt qua mọi ô nhập: phải được coi là chữ thường, không chạy như câu lệnh."""
from urllib.parse import quote

import pytest

ATTACKS = [
    "'; DROP TABLE orders; --",
    "' OR '1'='1",
    "x') OR 1=1 --",
    "' UNION SELECT cost_price FROM products --",
    "'; UPDATE products SET sale_price = 1; --",
    "$$; DELETE FROM orders; $$",
    "%s %(text)s %% {0} {q}",
    "\\'; SELECT pg_sleep(5); --",
]
SEARCHES = ["/products", "/customers", "/catalog", "/orders"]


def rows(shop):
    return [shop.sql.execute(f"SELECT * FROM {t} ORDER BY 1").fetchall() for t in ("orders", "order_items", "products", "customers", "debt_payments")]


@pytest.mark.parametrize("attack", ATTACKS)
def test_injection_in_search_and_path(shop, attack):
    shop.sell(("Rổ", 1, 20000), by="credit", customer="Cô Lan")
    before = rows(shop)
    for path in SEARCHES:
        found = shop.ok("GET", path, params={"q": attack})
        assert (found["orders"] if path == "/orders" else found) == [], path
    assert shop.ok("GET", "/orders", params={"q": attack, "all_days": True})["orders"] == []
    for name in ("date", "filter", "all_days"):
        assert shop.error("GET", "/orders", params={name: attack}) == (422, "INVALID_INPUT")
    assert shop.error("GET", "/products", params={"price": attack}) == (422, "INVALID_INPUT")
    assert shop.error("GET", "/reports", params={"period": attack}) == (422, "INVALID_INPUT")
    code = quote(attack, safe="")
    assert shop.error("GET", f"/orders/{code}") == (404, "NOT_FOUND")
    assert shop.error("POST", f"/orders/{code}/cancel") == (404, "NOT_FOUND")
    assert shop.error("GET", f"/debts/{code}") == (422, "INVALID_INPUT")
    assert rows(shop) == before


@pytest.mark.parametrize("attack", ATTACKS)
def test_injection_in_saved_names(shop, attack):
    """Tên chứa câu lệnh được lưu nguyên văn, tìm lại được, và không đụng tới dữ liệu khác."""
    shop.sell(("Rổ", 1, 20000))
    order = shop.sell((attack, 1, 5000), by="credit", customer=attack)
    assert (order["items"][0]["product_name"], order["customer_name"]) == (attack, attack)
    shop.edit(order["order_code"], (attack, 2, 5000), by="credit", customer=attack + " 2")
    assert [p["name"] for p in shop.ok("GET", "/catalog", params={"q": attack})] == [attack]
    assert shop.ok("PATCH", f"/products/{shop.product('Rổ')['id']}", json={"name": attack + " 3"})["name"] == attack + " 3"
    assert shop.money()["revenue"] == 30000 and len(shop.ok("GET", "/catalog")) == 2


def test_unknown_fields_cannot_become_columns(shop):
    """Tên cột trong câu UPDATE sản phẩm chỉ lấy từ ProductEdit."""
    shop.sell(("Rổ", 1, 20000))
    path = f"/products/{shop.product('Rổ')['id']}"
    before = rows(shop)
    shop.ok("PATCH", path, json={"id": 99, "name_key": "x", "created_at": None, "sale_price = 1, name": "x"})
    assert rows(shop) == before


@pytest.mark.parametrize("q", ["%", "_", "%%", "R%", "R_", "\\", "%'", "\\%"])
def test_like_wildcards_are_plain_text(shop, q):
    shop.sell(("Rổ", 1, 20000), by="credit", customer="Rô")
    for path in SEARCHES:
        found = shop.ok("GET", path, params={"q": q})
        assert (found["orders"] if path == "/orders" else found) == [], path


def test_wildcards_match_themselves(shop):
    for name in ("Khăn 100% cotton", "Khăn 100 cotton", "Mã a_b", "Mã axb", "Đĩa c\\d"):
        shop.sell((name, 1, 1000))
    find = lambda q: [p["name"] for p in shop.ok("GET", "/products", params={"q": q})]
    assert (find("100%"), find("a_b"), find("c\\d")) == (["Khăn 100% cotton"], ["Mã a_b"], ["Đĩa c\\d"])


def test_invisible_characters_do_not_break_server(shop):
    """Ký tự NUL và mã Unicode hỏng làm PostgreSQL báo lỗi nếu lọt xuống."""
    body = b'{"idempotency_key":"00000000-0000-0000-0000-000000000001","payment_method":"cash","items":[{"product_name":"R\\u0000\\ud800\\u200bo","sale_price":1000}]}'
    r = shop.client.post("/api/orders", content=body, headers={"Content-Type": "application/json"})
    assert r.status_code == 201 and r.json()["items"][0]["product_name"] == "Ro"
    for path in SEARCHES:
        shop.ok("GET", path + "?q=%00")
    assert shop.error("GET", "/orders/%00") == (404, "NOT_FOUND")
