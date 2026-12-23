"""Hôm nay và Báo cáo."""


def test_today_breakdown(shop):
    for i in range(6):
        shop.sell((f"SP {i}", i + 1, 1000))
    t = shop.ok("GET", "/today")
    assert [p["quantity_sold"] for p in t["top_products"]] == [6, 5, 4, 3, 2]
    assert sum(h["revenue"] for h in t["by_hour"]) == sum(c["revenue"] for c in t["by_category"]) == t["revenue"] == 21000
    assert t["by_hour"][t["peak_hour"]]["revenue"] > 0


def test_reports_periods_and_loss(shop):
    shop.sell(("Lỗ", 1, 10000), ("Lãi", 1, 10000), ("Chưa rõ", 1, 10000))
    shop.sell(("Lãi", 1, 10000), days_ago=6); shop.sell(("Lãi", 1, 10000), days_ago=7)
    shop.patch("Lỗ", cost_price=12000); shop.patch("Lãi", cost_price=4000)
    r = shop.ok("GET", "/reports", params={"period": "7_days"})
    assert [(p["name"], p["profit"]) for p in r["products"]] == [("Lãi", 12000), ("Lỗ", -2000), ("Chưa rõ", None)]
    assert len(r["days"]) == 7 and r["profit"] == 10000 == r["revenue"] - r["cost_amount"] - r["unknown_cost_revenue"]
    month = shop.ok("GET", "/reports", params={"period": "this_month"})
    assert month["from"].endswith("-01") and month["days"][-1]["date"] == month["to"]
