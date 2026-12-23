"""Kiểm thử qua API trên PostgreSQL thật. XÓA SẠCH cơ sở dữ liệu trong TEST_DATABASE_URL."""
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import conninfo_to_dict

URL = os.environ.get("TEST_DATABASE_URL", "")
if not str(conninfo_to_dict(URL).get("dbname", "")).startswith("test_"):
    pytest.exit("Đặt TEST_DATABASE_URL trỏ tới cơ sở dữ liệu có tên bắt đầu bằng test_ (xem README.md).", 2)
os.environ["DATABASE_URL"] = URL

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def sql():
    with psycopg.connect(URL, autocommit=True, options="-c timezone=Asia/Ho_Chi_Minh") as cx:
        cx.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
        for migration in sorted((Path(__file__).parents[1] / "migrations").glob("*.sql")):
            cx.execute(migration.read_text(encoding="utf-8"))
        yield cx


@pytest.fixture(scope="session")
def client(sql):
    with TestClient(app) as c:
        yield c


def changed(before, after):
    return {k: after[k] - before[k] for k in after if after[k] != before[k]}


class Shop:
    """Các thao tác của người bán, gọi qua API."""

    def __init__(self, client, sql):
        self.client, self.sql = client, sql

    def ok(self, method, path, status=200, **kw):
        r = self.client.request(method, "/api" + path, **kw)
        assert r.status_code == status, r.text
        return r.json()

    def error(self, method, path, **kw):
        r = self.client.request(method, "/api" + path, **kw)
        assert r.status_code >= 400, r.text
        assert r.json()["message"]
        return r.status_code, r.json()["code"]

    @staticmethod
    def body(*lines, by="cash", prepaid=0, customer=None, prepaid_by=None, key=True):
        body = {"payment_method": by, "items": [
            {"product_name": n, "quantity": q, "sale_price": p} for n, q, p in lines]}
        if by == "credit":
            body |= {"customer_name": customer, "paid_amount": prepaid, "prepaid_method": prepaid_by}
        return body | {"idempotency_key": str(uuid.uuid4())} if key else body

    def sell(self, *lines, days_ago=0, **kw):
        order = self.ok("POST", "/orders", 201, json=self.body(*lines, **kw))
        if days_ago:
            self.sql.execute("UPDATE orders SET sold_at = sold_at - %s * interval '1 day' WHERE order_code = %s", (days_ago, order["order_code"]))
        return order

    def edit(self, code, *lines, **kw):
        return self.ok("PUT", f"/orders/{code}", json=self.body(*lines, key=False, **kw))

    def product(self, name):
        return next(p for p in self.ok("GET", "/catalog") if p["name"] == name)

    def patch(self, product, **changes):
        return self.ok("PATCH", f"/products/{self.product(product)['id']}", json=changes)

    def next_day_for_cost(self, product):
        """Giả như giá gốc đã được nhập lần đầu từ hôm qua."""
        self.sql.execute("UPDATE products SET cost_first_set_at = cost_first_set_at - interval '1 day' WHERE name = %s", (product,))

    def money(self):
        t = self.ok("GET", "/today")
        assert t["revenue"] == t["cash_amount"] + t["transfer_amount"] + t["credit_amount"] - t["debt_collected"]
        return {k: t[k] for k in ("revenue", "cash_amount", "transfer_amount", "credit_amount", "debt_collected")}

    def customer(self, name):
        return next(c for c in self.ok("GET", "/customers", params={"q": name}) if c["name"] == name)

    def debt(self, name):
        return self.customer(name)["debt"]

    def pay_body(self, name, amount, by="cash"):
        return {"idempotency_key": str(uuid.uuid4()), "customer_id": self.customer(name)["id"], "amount": amount, "payment_method": by}

    def pay(self, name, amount, by="cash"):
        return self.ok("POST", "/debt-payments", 201, json=self.pay_body(name, amount, by))

    def audits(self, action):
        return self.sql.execute("SELECT old_values, new_values FROM audit_logs WHERE action = %s ORDER BY id", (action,)).fetchall()

    @staticmethod
    def together(n, job):
        with ThreadPoolExecutor(n) as pool:
            return list(pool.map(job, range(n)))


@pytest.fixture
def shop(client, sql):
    sql.execute("TRUNCATE products, customers, order_counters, orders, order_items, debt_payments, audit_logs RESTART IDENTITY CASCADE")
    return Shop(client, sql)
