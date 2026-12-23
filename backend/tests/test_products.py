"""Sản phẩm: danh mục, giá gốc, gộp."""


def test_at09_at10_cost_backfill_only_first_time(shop):
    shop.sell(("Tô canh", 4, 28000))
    r = shop.ok("GET", "/reports")
    assert (r["profit"], r["unknown_cost_revenue"], r["products"][0]["profit"]) == (0, 112000, None)
    assert [p["name"] for p in r["missing_cost_products"]] == ["Tô canh"]
    shop.patch("Tô canh", cost_price=20000)
    assert shop.ok("GET", "/reports")["profit"] == 32000
    shop.next_day_for_cost("Tô canh")
    shop.patch("Tô canh", cost_price=22000, sale_price=30000)
    r = shop.ok("GET", "/reports")
    assert (r["revenue"], r["profit"], r["missing_cost_products"]) == (112000, 32000, [])
    assert shop.audits("update")[-1] == ({"sale_price": 28000, "cost_price": 20000}, {"sale_price": 30000, "cost_price": 22000})


def test_at11_rename_collision_then_merge(shop):
    shop.sell(("Rá nhựa", 3, 20000)); shop.sell(("Rổ nhựa", 2, 20000))
    shop.patch("Rá nhựa", cost_price=15000)
    drop, keep = shop.product("Rá nhựa")["id"], shop.product("Rổ nhựa")["id"]
    r = shop.client.patch(f"/api/products/{drop}", json={"name": " rổ  NHỰA"})
    assert (r.status_code, r.json()["code"], r.json()["existing_product"]["id"]) == (409, "PRODUCT_NAME_EXISTS", keep)
    before = shop.money()
    merged = shop.ok("POST", f"/products/{drop}/merge", json={"target_id": keep})
    assert (merged["name"], merged["quantity_sold"], merged["cost_price"]) == ("Rổ nhựa", 5, 15000)
    assert shop.money() == before and len(shop.ok("GET", "/catalog")) == 1
    assert shop.ok("GET", "/reports")["profit"] == 25000


def test_at13_accents_distinguish_but_search_ignores(shop):
    shop.sell(("Bàn chải", 1, 12000)); shop.sell(("Bạn chải", 1, 13000)); shop.sell(("  bàn   CHẢI ", 1, 12000))
    assert len(shop.ok("GET", "/catalog")) == 2
    assert {p["name"] for p in shop.ok("GET", "/products", params={"q": "ban chai"})} == {"Bàn chải", "Bạn chải"}
    assert shop.ok("GET", "/products", params={"q": "bạn"})[0]["name"] == "Bạn chải"


def test_suggest_by_price(shop):
    shop.sell(("Rổ", 1, 20000), ("Rá", 1, 20000), ("Chảo", 1, 90000))
    assert {p["name"] for p in shop.ok("GET", "/products", params={"price": 20000})} == {"Rổ", "Rá"}
    assert shop.ok("GET", "/products") == []


def test_cost_price_only_where_allowed(shop):
    """FR-39: giá gốc chỉ có ở /catalog và /reports."""
    code = shop.sell(("Rổ", 1, 20000))["order_code"]
    shop.patch("Rổ", cost_price=12345)
    for path in ("/products?q=ro", "/today", "/orders", f"/orders/{code}", "/debts", "/customers"):
        text = shop.client.get("/api" + path).text
        assert "cost" not in text and "profit" not in text and "12345" not in text, path


def test_product_edit_errors(shop):
    shop.sell(("Rổ", 1, 20000))
    path = f"/products/{shop.product('Rổ')['id']}"
    assert shop.error("PATCH", path, json={"name": " "}) == (422, "PRODUCT_NAME_REQUIRED")
    assert shop.error("PATCH", path, json={"cost_price": 0}) == (422, "INVALID_PRICE")
    assert shop.error("PATCH", path, json={"cost_price": None}) == (422, "INVALID_INPUT")
    assert shop.error("POST", path + "/merge", json={"target_id": shop.product("Rổ")["id"]}) == (422, "INVALID_INPUT")
    assert shop.ok("PATCH", path, json={"name": "RỔ", "category": "Đồ nhựa"})["name"] == "RỔ"


def test_correct_cost_on_first_day(shop):
    """BR-10: gõ nhầm 2.000 thay vì 20.000, sửa ngay trong ngày thì cả đơn cũ và đơn bán sau lúc gõ nhầm đều đúng lại."""
    shop.sell(("Tô", 1, 28000), days_ago=3)
    assert not shop.product("Tô")["cost_correctable"]
    assert shop.patch("Tô", cost_price=2000)["cost_correctable"]
    shop.sell(("Tô", 1, 28000))
    shop.patch("Tô", cost_price=21000); shop.patch("Tô", cost_price=20000)
    r = shop.ok("GET", "/reports", params={"period": "7_days"})
    assert (r["cost_amount"], r["profit"]) == (40000, 16000)
    assert [old["cost_price"] for old, _ in shop.audits("update")] == [None, 2000, 21000]
    shop.next_day_for_cost("Tô")
    assert not shop.patch("Tô", cost_price=25000)["cost_correctable"]
    assert shop.ok("GET", "/reports", params={"period": "7_days"})["cost_amount"] == 40000


def test_correct_cost_after_merge(shop):
    shop.sell(("Rá", 1, 30000)); shop.sell(("Rổ", 1, 30000))
    shop.patch("Rá", cost_price=1000)
    shop.ok("POST", f"/products/{shop.product('Rá')['id']}/merge", json={"target_id": shop.product("Rổ")["id"]})
    assert shop.patch("Rổ", cost_price=10000)["cost_correctable"]      # ngày nhập đầu đi theo giá gốc được lấy
    assert shop.ok("GET", "/reports")["cost_amount"] == 20000
    shop.sell(("Rế", 1, 30000)); shop.patch("Rế", cost_price=7000)
    shop.ok("POST", f"/products/{shop.product('Rế')['id']}/merge", json={"target_id": shop.product("Rổ")["id"]})
    shop.patch("Rổ", cost_price=12000)
    assert shop.ok("GET", "/reports")["cost_amount"] == 12000 * 2 + 7000   # giá riêng của sản phẩm bị gộp giữ nguyên
