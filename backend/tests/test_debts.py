"""Sổ nợ và thu nợ."""
from tests.conftest import changed


def test_at06_at07_collect_debt(shop):
    shop.sell(("Nồi", 2, 300000), by="credit", customer="Quán Bình An")
    r = shop.client.post("/api/debt-payments", json=shop.pay_body("Quán Bình An", 700000))
    assert (r.status_code, r.json()["code"]) == (409, "PAYMENT_EXCEEDS_DEBT")
    assert r.json()["message"] == "Khách chỉ còn nợ 600.000, không thu được 700.000."
    before = shop.money()
    assert shop.pay("Quán Bình An", 500000, "transfer")["debt"] == 100000
    assert changed(before, shop.money()) == {"transfer_amount": 500000, "debt_collected": 500000}


def test_at14_customers_by_full_name(shop):
    shop.sell(("Chổi", 1, 12000), by="credit", customer="Nguyễn Thị Lan")
    shop.sell(("Chổi", 2, 12000), by="credit", customer="Trần Thị Lan")
    d = shop.ok("GET", "/debts")
    assert (d["total_debt"], d["debtor_count"], [c["debt"] for c in d["customers"]]) == (36000, 2, [24000, 12000])


def test_cancel_payment_only_today(shop):
    shop.sell(("Rổ", 1, 100000), by="credit", customer="Cô Lan")
    p = shop.pay("Cô Lan", 30000)
    assert shop.ok("POST", f"/debt-payments/{p['id']}/cancel")["debt"] == 100000
    assert shop.error("POST", f"/debt-payments/{p['id']}/cancel") == (409, "PAYMENT_CANCELLED")
    assert len(shop.audits("cancel")) == 1
    p = shop.pay("Cô Lan", 30000)
    shop.sql.execute("UPDATE debt_payments SET paid_at = paid_at - interval '1 day' WHERE id = %s", (p["id"],))
    assert shop.error("POST", f"/debt-payments/{p['id']}/cancel") == (409, "PAYMENT_NOT_CANCELLABLE")
    history = shop.ok("GET", f"/debts/{p['customer_id']}")["history"]
    assert [h["type"] for h in history] == ["payment", "order", "payment"] and not history[2]["cancellable"]


def test_overpaid_is_not_negative_debt(shop):
    code = shop.sell(("Rổ", 1, 100000), by="credit", customer="Cô Lan")["order_code"]
    shop.sell(("Rổ", 1, 70000), by="credit", customer="Chú Ba")
    shop.pay("Cô Lan", 40000)
    shop.ok("POST", f"/orders/{code}/cancel")
    d = shop.ok("GET", "/debts")
    assert (d["total_debt"], d["debtor_count"]) == (70000, 1)
    assert {k: d["customers"][1][k] for k in ("name", "debt", "overpaid")} == {"name": "Cô Lan", "debt": 0, "overpaid": 40000}
    assert shop.error("POST", f"/orders/{code}/cancel") == (409, "ORDER_CANCELLED")
    shop.ok("POST", f"/orders/{code}/restore")
    assert shop.debt("Cô Lan") == 60000


def test_debtors_show_latest_activity_and_settled(shop):
    shop.sell(("Rổ", 1, 50000), by="credit", customer="Cô Lan")
    shop.sell(("Rổ", 1, 70000), by="credit", customer="Chú Ba")
    code = shop.sell(("Rổ", 1, 90000), by="credit", customer="Khách hủy")["order_code"]
    shop.ok("POST", f"/orders/{code}/cancel")
    shop.pay("Cô Lan", 50000)
    d = shop.ok("GET", "/debts")
    assert [(c["name"], c["debt"], c["last_type"]) for c in d["customers"]] == [("Chú Ba", 70000, "order"), ("Cô Lan", 0, "payment")]
    assert (d["total_debt"], d["debtor_count"]) == (70000, 1)
