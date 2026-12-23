"""Hôm nay và Báo cáo. Mọi số đều đọc từ 3 view, không lưu riêng."""
from datetime import timedelta

from app import db
from app.schemas import CATEGORIES
from app.utils import dates

TOTALS = ("order_count", "revenue", "cash_amount", "transfer_amount", "credit_amount", "debt_collected")


def day_totals(cx, day) -> dict:
    return cx.execute(f"SELECT {', '.join(TOTALS)} FROM daily_totals WHERE business_date = %s", (day,)).fetchone() or dict.fromkeys(TOTALS, 0)


def today() -> dict:
    """Không trả giá gốc và lãi (FR-39)."""
    with db.read() as cx:
        day = dates.today(cx)
        now, yesterday = day_totals(cx, day), day_totals(cx, day - timedelta(days=1))
        hours = {r["hour"]: r["revenue"] for r in cx.execute(
            "SELECT extract(hour FROM sold_at)::int AS hour, sum(total_amount)::bigint AS revenue FROM orders "
            "WHERE sold_date = %s AND cancelled_at IS NULL GROUP BY 1", (day,))}
        categories = {r["category"]: r["revenue"] for r in cx.execute(
            "SELECT category, sum(revenue)::bigint AS revenue FROM daily_product_profits JOIN products ON id = product_id "
            "WHERE business_date = %s GROUP BY 1", (day,))}
        top = cx.execute("SELECT product_id, name, quantity_sold, revenue FROM daily_product_profits JOIN products ON id = product_id "
                         "WHERE business_date = %s ORDER BY quantity_sold DESC, revenue DESC, name LIMIT 5", (day,)).fetchall()
    return {
        "date": day, **now,
        "yesterday": {"revenue": yesterday["revenue"], "order_count": yesterday["order_count"]},
        "revenue_change": now["revenue"] - yesterday["revenue"],
        "order_count_change": now["order_count"] - yesterday["order_count"],
        "by_hour": [{"hour": h, "revenue": hours.get(h, 0)} for h in range(24)],
        "peak_hour": max(hours, key=lambda h: (hours[h], -h), default=None),
        "by_category": [{"category": c, "revenue": categories.get(c, 0)} for c in CATEGORIES],
        "top_products": top,
    }


SUMS = ("sum(revenue)::bigint AS revenue, sum(cost_amount)::bigint AS cost_amount, sum(unknown_cost_revenue)::bigint AS unknown_cost_revenue, "
        "sum(revenue - cost_amount - unknown_cost_revenue)::bigint AS profit")


def report(period: str) -> dict:
    """Lãi = doanh thu − tiền gốc − phần chưa rõ gốc. Sản phẩm chưa rõ gốc hoàn toàn thì profit và cost_amount là null (BR-09)."""
    with db.read() as cx:
        start, end = dates.period_range(period, dates.today(cx))
        by_day = {r["business_date"]: r for r in cx.execute(
            f"SELECT business_date, {SUMS} FROM daily_product_profits WHERE business_date BETWEEN %s AND %s GROUP BY 1", (start, end))}
        products = cx.execute(
            f"SELECT product_id, name, sum(quantity_sold)::bigint AS quantity_sold, {SUMS} FROM daily_product_profits "
            "JOIN products ON id = product_id WHERE business_date BETWEEN %s AND %s GROUP BY product_id, name", (start, end)).fetchall()
    for p in products:
        if p["unknown_cost_revenue"] == p["revenue"]:
            p["cost_amount"] = p["profit"] = None
    products.sort(key=lambda p: (p["profit"] is None, -(p["profit"] or 0), -p["revenue"], p["name"]))
    return {
        "period": period, "from": start, "to": end,
        **{k: sum(r[k] for r in by_day.values()) for k in ("revenue", "cost_amount", "unknown_cost_revenue", "profit")},
        "days": [{"date": d, "revenue": by_day[d]["revenue"] if d in by_day else 0,
                 "profit": by_day[d]["profit"] if d in by_day else 0} for d in dates.each_day(start, end)],
        "products": products,
        "missing_cost_products": [{"product_id": p["product_id"], "name": p["name"]} for p in products if p["unknown_cost_revenue"]],
    }
