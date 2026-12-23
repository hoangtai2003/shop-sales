"""Sổ nợ: công nợ và thu nợ."""
from fastapi import APIRouter, Response

from app.schemas import RecordId
from app.schemas.debts import CustomerDebt, DebtList, DebtPaymentCreate, DebtPaymentOut
from app.services import debts

router = APIRouter(tags=["Sổ nợ"])


@router.get("/debts", response_model=DebtList)
def list_debts():
    return debts.list_debtors()


@router.get("/debts/{customer_id}", response_model=CustomerDebt)
def get_debt(customer_id: RecordId):
    return debts.history(customer_id)


@router.post("/debt-payments", status_code=201, response_model=DebtPaymentOut)
def create_payment(body: DebtPaymentCreate, response: Response):
    """Trả 201 khi thu mới, 200 khi idempotency_key đã lưu trước đó."""
    payment, created = debts.collect(body)
    response.status_code = 201 if created else 200
    return payment


@router.post("/debt-payments/{payment_id}/cancel", response_model=DebtPaymentOut)
def cancel_payment(payment_id: RecordId):
    return debts.cancel_payment(payment_id)
