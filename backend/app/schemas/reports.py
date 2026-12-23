"""Số liệu Hôm nay và Báo cáo."""
import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas import Category

Period = Literal["today", "7_days", "this_month"]


class YesterdayTotals(BaseModel):
    revenue: int
    order_count: int


class HourRevenue(BaseModel):
    hour: int
    revenue: int


class CategoryRevenue(BaseModel):
    category: Category
    revenue: int


class TopProduct(BaseModel):
    product_id: int
    name: str
    quantity_sold: int
    revenue: int


class TodayOut(BaseModel):
    """Không có giá gốc và lãi (FR-39)."""
    date: dt.date
    order_count: int
    revenue: int
    cash_amount: int
    transfer_amount: int
    credit_amount: int
    debt_collected: int
    yesterday: YesterdayTotals
    revenue_change: int
    order_count_change: int
    by_hour: list[HourRevenue]
    peak_hour: int | None
    by_category: list[CategoryRevenue]
    top_products: list[TopProduct]


class DayProfit(BaseModel):
    date: dt.date
    revenue: int
    profit: int


class ProductProfit(BaseModel):
    """Chưa rõ gốc hoàn toàn thì cost_amount và profit để trống (BR-09)."""
    product_id: int
    name: str
    quantity_sold: int
    revenue: int
    cost_amount: int | None
    unknown_cost_revenue: int
    profit: int | None


class MissingCostProduct(BaseModel):
    product_id: int
    name: str


class ReportOut(BaseModel):
    period: Period
    from_: dt.date = Field(alias="from")
    to: dt.date
    revenue: int
    cost_amount: int
    unknown_cost_revenue: int
    profit: int
    days: list[DayProfit]
    products: list[ProductProfit]
    missing_cost_products: list[MissingCostProduct]
