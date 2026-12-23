"""Bán hàng và Sổ đơn."""
import datetime as dt
from typing import Literal

from fastapi import APIRouter, Query, Response

from app.schemas.orders import OrderCreate, OrderEdit, OrderList, OrderOut
from app.services import orders

router = APIRouter(prefix="/orders", tags=["Đơn hàng"])


@router.post("", status_code=201, response_model=OrderOut)
def create_order(body: OrderCreate, response: Response):
    """Trả 201 khi tạo mới, 200 khi idempotency_key đã lưu trước đó."""
    order, created = orders.create(body)
    response.status_code = 201 if created else 200
    return order


@router.get("", response_model=OrderList)
def list_orders(date: dt.date | None = None, q: str = Query("", max_length=200),
                filter: Literal["cash", "transfer", "credit", "cancelled"] | None = None, all_days: bool = False):
    return orders.search(date, q, filter, all_days)


@router.get("/{order_code}", response_model=OrderOut)
def get_order(order_code: str):
    return orders.get(order_code)


@router.put("/{order_code}", response_model=OrderOut)
def edit_order(order_code: str, body: OrderEdit):
    return orders.edit(order_code, body)


@router.post("/{order_code}/cancel", response_model=OrderOut)
def cancel_order(order_code: str):
    return orders.cancel(order_code)


@router.post("/{order_code}/restore", response_model=OrderOut)
def restore_order(order_code: str):
    return orders.restore(order_code)
