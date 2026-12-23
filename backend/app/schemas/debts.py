"""Công nợ và thu nợ."""
import datetime as dt
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt

from app.schemas import MAX_ID, PaidBy
from app.schemas.customers import CustomerBalance


class DebtPaymentCreate(BaseModel):
    idempotency_key: UUID
    customer_id: Annotated[StrictInt, Field(ge=1, le=MAX_ID)]
    amount: StrictInt
    payment_method: PaidBy


class DebtPaymentOut(CustomerBalance):
    """Lần thu kèm số khách còn nợ sau đó."""
    id: int
    amount: int
    payment_method: PaidBy
    paid_at: dt.datetime
    cancelled_at: dt.datetime | None


class Debtor(CustomerBalance):
    """Kèm lần mua chịu hoặc trả nợ gần nhất."""
    last_type: Literal["order", "payment"]
    last_at: dt.datetime


class DebtList(BaseModel):
    total_debt: int
    debtor_count: int
    customers: list[Debtor]


class HistoryOrder(BaseModel):
    type: Literal["order"]
    at: dt.datetime
    order_code: str
    total_amount: int
    paid_amount: int
    debt_amount: int
    cancelled_at: dt.datetime | None


class HistoryPayment(BaseModel):
    type: Literal["payment"]
    at: dt.datetime
    id: int
    amount: int
    payment_method: PaidBy
    cancelled_at: dt.datetime | None
    cancellable: bool                       # chỉ bỏ được lần thu trong ngày (FR-35)


class CustomerDebt(CustomerBalance):
    history: list[Annotated[HistoryOrder | HistoryPayment, Field(discriminator="type")]]
