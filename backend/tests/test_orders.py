"""Bán hàng và Sổ đơn."""
import pytest

from tests.conftest import changed


def test_at01_first_sale_creates_product(shop):
    order = shop.sell(("Thớt gỗ", 1, 55000))
    assert order["order_code"].endswith("-001") and order["sold_at"].endswith("+07:00")
    p = shop.product("Thớt gỗ")
    assert (p["sale_price"], p["cost_price"], p["category"], p["quantity_sold"]) == (55000, None, "Khác", 1)


def test_at02_name_required_and_nothing_saved(shop):
    assert shop.error("POST", "/orders", json=shop.body(("  ", 1, 35000))) == (422, "PRODUCT_NAME_REQUIRED")
    assert shop.sell(("Rổ", 1, 1000))["order_code"].endswith("-001")


def test_at05_at08_credit_sale_then_cancel(shop):
    before = shop.money()
    order = shop.sell(("Rổ nhựa", 2, 105000), by="credit", prepaid=60000, prepaid_by="cash", customer="Cô Lan")
    assert order["debt_amount"] == 150000 == shop.debt("Cô Lan")
    assert changed(before, shop.money()) == {"revenue": 210000, "cash_amount": 60000, "credit_amount": 150000}
    shop.ok("POST", f"/orders/{order['order_code']}/cancel")
    assert shop.money() == before and shop.debt("Cô Lan") == 0
    assert shop.ok("GET", "/orders")["orders"][0]["cancelled_at"]


def test_at15_cancel_yesterday(shop):
    code = shop.sell(("Ấm chén", 1, 185000), days_ago=1)["order_code"]
    shop.sell(("Bát", 1, 60000), days_ago=1); shop.sell(("Bát", 1, 10000))
    assert shop.ok("GET", "/today")["yesterday"]["revenue"] == 245000
    shop.ok("POST", f"/orders/{code}/cancel")
    t = shop.ok("GET", "/today")
    assert (t["yesterday"]["revenue"], t["revenue"], t["revenue_change"]) == (60000, 10000, -50000)
    old, new = shop.audits("cancel")[0]
    assert old["cancelled_at"] is None and new["cancelled_at"]


def test_at16_edit_today(shop):
    order = shop.sell(("Thớt gỗ", 1, 55000))
    before = shop.money()
    edited = shop.edit(order["order_code"], ("Thớt gỗ", 2, 55000))
    assert (edited["order_code"], edited["sold_at"]) == (order["order_code"], order["sold_at"])
    assert changed(before, shop.money()) == {"revenue": 55000, "cash_amount": 55000}
    assert shop.audits("update")[0][0]["total_amount"] == 55000


def test_at17_not_editable(shop):
    old = shop.sell(("Thớt", 1, 55000), days_ago=1)["order_code"]
    cancelled = shop.sell(("Thớt", 1, 55000))["order_code"]
    shop.ok("POST", f"/orders/{cancelled}/cancel")
    before = shop.money()
    body = shop.body(("Thớt", 9, 55000), key=False)
    assert shop.error("PUT", f"/orders/{old}", json=body) == (409, "ORDER_NOT_EDITABLE")
    assert shop.error("PUT", f"/orders/{cancelled}", json=body) == (409, "ORDER_CANCELLED")
    assert not any(shop.ok("GET", f"/orders/{c}")["editable"] for c in (old, cancelled))
    assert shop.money() == before


def test_at18_prepaid_by_transfer(shop):
    before = shop.money()
    shop.sell(("Xoong", 1, 210000), by="credit", prepaid=60000, prepaid_by="transfer", customer="Chú Ba")
    assert changed(before, shop.money()) == {"revenue": 210000, "transfer_amount": 60000, "credit_amount": 150000}
    assert shop.debt("Chú Ba") == 150000


def test_at19_search_all_days(shop):
    shop.sell(("Bộ ấm chén", 1, 185000), days_ago=1); shop.sell(("Bát", 1, 5000))
    assert shop.ok("GET", "/orders", params={"q": "am chen"})["orders"] == []
    found = shop.ok("GET", "/orders", params={"q": "am chen", "all_days": True})["orders"]
    assert len(found) == 1 and found[0]["sold_date"] == shop.ok("GET", "/reports", params={"period": "7_days"})["days"][-2]["date"]


@pytest.mark.parametrize("change, code", [
    ({"items": []}, "ORDER_EMPTY"),
    ({"items": [{"product_name": "Rổ", "sale_price": 0}]}, "INVALID_PRICE"),
    ({"items": [{"product_name": "Rổ"}]}, "INVALID_PRICE"),
    ({"items": [{"product_name": "Rổ", "sale_price": 1000, "quantity": 0}]}, "INVALID_QUANTITY"),
    ({"items": [{"product_name": "Rổ", "sale_price": 1000.5}]}, "INVALID_INPUT"),
    ({"items": [{"product_name": "Rổ", "sale_price": 1000, "category": "Lạ"}]}, "INVALID_INPUT"),
    ({"payment_method": None}, "INVALID_INPUT"),
    ({"customer_name": " "}, "CUSTOMER_REQUIRED"),
    ({"paid_amount": 50000}, "PREPAID_TOO_HIGH"),
    ({"paid_amount": -1}, "INVALID_INPUT"),
    ({"paid_amount": 1000}, "PREPAID_METHOD_REQUIRED"),
])
def test_order_errors(shop, change, code):
    body = shop.body(("Rổ", 1, 50000), by="credit", customer="Cô Lan") | change
    assert shop.error("POST", "/orders", json=body) == (422, code)
    assert shop.ok("GET", "/orders")["orders"] == [] and shop.ok("GET", "/catalog") == []


def test_quantity_defaults_to_one_and_category_kept(shop):
    body = shop.body(("Rổ", None, 5000))
    body["items"][0]["category"] = "Đồ nhựa"
    assert shop.ok("POST", "/orders", 201, json=body)["items"] == [
        {"product_name": "Rổ", "quantity": 1, "sale_price": 5000, "amount": 5000, "category": "Đồ nhựa"}]


def test_bargained_price_keeps_catalog_price(shop):
    shop.sell(("Rổ", 1, 20000)); shop.sell(("Rổ", 1, 18000))
    assert shop.product("Rổ")["sale_price"] == 20000


def test_edit_credit_order(shop):
    code = shop.sell(("Chảo", 1, 210000), by="credit", prepaid=60000, prepaid_by="cash", customer="Cô Tư")["order_code"]
    shop.edit(code, ("Chảo", 1, 300000), by="credit", prepaid=100000, prepaid_by="transfer", customer="Cô Năm")
    m = shop.money()
    assert (m["cash_amount"], m["transfer_amount"], m["credit_amount"]) == (0, 100000, 200000)
    assert (shop.debt("Cô Tư"), shop.debt("Cô Năm")) == (0, 200000)
    old, new = shop.audits("update")[0]
    assert (old["payment_method"], old["paid_amount"], old["prepaid_method"]) == ("credit", 60000, "cash")
    assert new["customer_id"] != old["customer_id"]
    shop.edit(code, ("Chảo", 1, 300000))
    assert shop.debt("Cô Năm") == 0 and shop.money()["cash_amount"] == 300000


def test_edit_keeps_frozen_cost(shop):
    shop.sell(("Tô", 1, 30000)); shop.patch("Tô", cost_price=20000); shop.next_day_for_cost("Tô")
    code = shop.sell(("Tô", 1, 30000))["order_code"]
    shop.patch("Tô", cost_price=25000)
    shop.edit(code, ("Tô", 2, 30000))
    assert shop.ok("GET", "/reports")["cost_amount"] == 60000


def test_order_book_search_and_filter(shop):
    a = shop.sell(("Rổ nhựa Đỏ", 1, 45000))["order_code"]
    b = shop.sell(("Chảo", 1, 185000), by="credit", customer="Cô Đào")["order_code"]
    c = shop.sell(("Thớt 100%", 1, 1000), by="transfer")["order_code"]
    shop.ok("POST", f"/orders/{c}/cancel")
    shop.patch("Rổ nhựa Đỏ", name="Rổ xanh")
    find = lambda **p: [o["order_code"] for o in shop.ok("GET", "/orders", params=p)["orders"]]
    assert find() == [c, b, a]
    assert find(q="nhua do") == find(q="xanh") == find(q="45k") == find(q="45.000") == find(q="001") == find(q=a.lower()) == [a]
    assert find(q="co dao") == find(q="185000") == find(filter="credit") == [b]
    assert find(q="1") == [c, a]   # số thứ tự 001, và tên có chữ "1"
    assert find(q="100%") == find(filter="cancelled") == [c]
    assert find(filter="transfer") == [] and find(q="2", all_days=True) == [] and find(q="_") == []
    assert find(date="2020-01-01") == []


def test_all_days_limit(shop):
    shop.sell(("Rổ", 1, 1000))
    shop.sql.execute("INSERT INTO orders (order_code, idempotency_key, sold_at, payment_method, total_amount, paid_amount) "
                     "SELECT 'T' || i, gen_random_uuid(), now() - interval '2 days', 'cash', 777, 777 FROM generate_series(1, 51) i")
    r = shop.ok("GET", "/orders", params={"q": "777", "all_days": True})
    assert (len(r["orders"]), r["has_more"]) == (50, True)


def test_input_limits(shop):
    """SRS 4.8: máy chủ cũng chặn các giới hạn ô nhập."""
    shop.sell(("R" * 100, 999, 99_999_999))
    for line, code in [(("R" * 101, 1, 1), "INVALID_INPUT"), (("Rổ", 1000, 1), "INVALID_QUANTITY"), (("Rổ", 1, 100_000_000), "INVALID_PRICE")]:
        assert shop.error("POST", "/orders", json=shop.body(line)) == (422, code)
    assert shop.error("GET", "/orders", params={"date": "2999-01-01"}) == (422, "INVALID_DATE")


def test_order_book_day_revenue_and_edit_trace(shop):
    code = shop.sell(("Thớt", 1, 55000))["order_code"]
    shop.sell(("Rổ", 1, 20000), by="transfer")
    order = shop.edit(code, ("Thớt", 2, 55000))
    assert order["previous_total"] == 55000 and order["edited_at"].endswith("+07:00")
    assert shop.ok("GET", "/orders", params={"q": "ro", "filter": "transfer"})["revenue"] == 130000
    assert shop.ok("GET", "/orders", params={"all_days": True})["revenue"] is None
    assert shop.ok("GET", "/orders", params={"date": "2020-01-01"})["revenue"] == 0
