"""Nhiều máy thao tác cùng lúc và bấm lưu nhiều lần."""
import threading
import time

import psycopg

from tests.conftest import URL


def test_at12_concurrent_saves(shop):
    codes = shop.together(20, lambda i: shop.sell(("Hàng mới", 1, 10000), ("Bát sứ", 1, 12000))["order_code"])
    assert sorted(int(c[-3:]) for c in codes) == list(range(1, 21))
    assert shop.money()["revenue"] == 440000 and len(shop.ok("GET", "/catalog")) == 2


def test_same_key_saves_once(shop):
    body = shop.body(("Rổ", 1, 20000))
    replies = shop.together(10, lambda i: shop.client.post("/api/orders", json=body))
    assert sorted(r.status_code for r in replies) == [200] * 9 + [201]
    assert len({r.json()["order_code"] for r in replies}) == 1 and shop.money()["revenue"] == 20000


def test_payment_same_key_and_last_debt_race(shop):
    shop.sell(("Rổ", 1, 100000), by="credit", customer="Cô Lan")
    replies = shop.together(5, lambda i: shop.client.post("/api/debt-payments", json=shop.pay_body("Cô Lan", 100000)))
    assert sorted(r.status_code for r in replies) == [201, 409, 409, 409, 409]
    shop.sell(("Rổ", 1, 100000), by="credit", customer="Cô Lan")
    body = shop.pay_body("Cô Lan", 40000)
    assert sorted(r.status_code for r in shop.together(5, lambda i: shop.client.post("/api/debt-payments", json=body))) == [200] * 4 + [201]
    assert shop.debt("Cô Lan") == 60000


def test_edit_waits_for_first_cost(shop):
    """Máy A đang nhập giá gốc lần đầu, máy B sửa đơn: B phải chờ và nhận giá đã tính bù."""
    code = shop.sell(("Ca inox", 1, 50000))["order_code"]
    with psycopg.connect(URL) as a:
        a.execute("SELECT 1 FROM products FOR UPDATE")
        a.execute("UPDATE products SET cost_price = 30000")
        a.execute("UPDATE order_items SET cost_price = 30000")
        t = threading.Thread(target=shop.edit, args=(code, ("Ca inox", 2, 50000)))
        t.start()
        deadline = time.monotonic() + 10
        while not shop.sql.execute("SELECT count(*) FROM pg_stat_activity WHERE %s = ANY(pg_blocking_pids(pid))", (a.info.backend_pid,)).fetchone()[0]:
            assert time.monotonic() < deadline, "máy sửa đơn không chờ"
            time.sleep(0.01)
        a.commit()
        t.join()
    assert shop.sql.execute("SELECT quantity, cost_price FROM order_items").fetchall() == [(2, 30000)]


def test_mixed_concurrent_writes(shop):
    """Bán, nhập giá gốc, gộp và sửa đơn cùng lúc: không lỗi máy chủ, số liệu vẫn khớp."""
    codes = [shop.sell((f"SP {i % 4}", 1, 10000))["order_code"] for i in range(8)]
    ids = [shop.product(f"SP {i}")["id"] for i in range(4)]
    def job(i):
        c = shop.client
        return [
            lambda: c.post("/api/orders", json=shop.body(("SP 3", 1, 10000), ("SP 0", 1, 10000), ("SP 1", 1, 10000))),
            lambda: c.put(f"/api/orders/{codes[i % 8]}", json=shop.body(("SP 1", 2, 10000), ("SP 2", 1, 10000), key=False)),
            lambda: c.patch(f"/api/products/{ids[i % 4]}", json={"cost_price": 5000 + i}),
            lambda: c.post(f"/api/products/{ids[i // 4 % 2]}/merge", json={"target_id": ids[2]}),
        ][i % 4]().status_code
    assert set(shop.together(32, job)) <= {200, 201, 404}
    shop.money()
    assert shop.sql.execute("SELECT count(*) FROM orders o WHERE total_amount <> (SELECT sum(quantity * sale_price) FROM order_items WHERE order_id = o.id)").fetchone()[0] == 0
    assert shop.sql.execute("SELECT count(*) FROM order_items i JOIN products p ON p.id = product_id WHERE p.cost_price IS NOT NULL AND i.cost_price IS NULL").fetchone()[0] == 0
