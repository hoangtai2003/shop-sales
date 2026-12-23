"""Gợi ý khách khi ghi nợ."""
from fastapi import APIRouter, Query

from app.schemas.customers import CustomerSuggestion
from app.services import customers

router = APIRouter(tags=["Khách hàng"])


@router.get("/customers", response_model=list[CustomerSuggestion])
def suggest_customers(q: str = Query("", max_length=200)):
    return customers.suggest(q)
