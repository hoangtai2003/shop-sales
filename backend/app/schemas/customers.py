"""Khách hàng. Khách trả dư thì debt = 0 và overpaid > 0 (FR-36)."""
from pydantic import BaseModel


class CustomerSuggestion(BaseModel):
    id: int
    name: str
    debt: int
    overpaid: int


class CustomerBalance(BaseModel):
    customer_id: int
    name: str
    debt: int
    overpaid: int
