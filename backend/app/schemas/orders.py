"""Đơn hàng: dữ liệu gửi lên và trả về. Không trả giá gốc (FR-39)."""
import datetime as dt
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt

from app.schemas import Category, PaidBy, PaymentMethod

MAX_QUANTITY = 999         # SRS 4.8
MAX_LINES = 200


class OrderLine(BaseModel):
    product_name: str | None = None
    quantity: StrictInt | None = None       # để trống là 1 (BR-01)
    sale_price: StrictInt | None = None
    category: Category | None = None        # chỉ dùng khi sản phẩm chưa có trong danh mục


class OrderEdit(BaseModel):
    payment_method: PaymentMethod   # bắt buộc, để sửa đơn không vô tình xóa nợ
    customer_name: str | None = None
    paid_amount: StrictInt | None = None    # chỉ đọc khi ghi nợ: tiền khách trả trước
    prepaid_method: PaidBy | None = None
    items: list[OrderLine] = Field(max_length=MAX_LINES)


class OrderCreate(OrderEdit):
    idempotency_key: UUID


class OrderLineOut(BaseModel):
    product_name: str
    quantity: int
    sale_price: int
    amount: int
    category: Category


class OrderOut(BaseModel):
    order_code: str
    sold_at: dt.datetime
    sold_date: dt.date
    payment_method: PaymentMethod
    total_amount: int
    paid_amount: int
    prepaid_method: PaidBy | None
    debt_amount: int
    customer_name: str | None
    cancelled_at: dt.datetime | None
    edited_at: dt.datetime | None           # lần sửa gần nhất, kèm tổng tiền trước khi sửa
    previous_total: int | None
    editable: bool                          # có hiện nút Sửa không (FR-16)
    items: list[OrderLineOut]


class OrderSummaryLine(BaseModel):
    product_name: str
    quantity: int


class OrderSummary(BaseModel):
    order_code: str
    sold_at: dt.datetime
    sold_date: dt.date
    payment_method: PaymentMethod
    total_amount: int
    debt_amount: int
    customer_name: str | None
    cancelled_at: dt.datetime | None
    items: list[OrderSummaryLine]


class OrderList(BaseModel):
    date: dt.date | None                    # trống khi tìm mọi ngày
    revenue: int | None                     # doanh thu cả ngày, không phụ thuộc ô tìm và bộ lọc; trống khi tìm mọi ngày
    orders: list[OrderSummary]
    has_more: bool                          # còn đơn chưa hiện khi tìm mọi ngày
