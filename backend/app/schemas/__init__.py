"""Kiểu dùng chung. Quy tắc nghiệp vụ kiểm tra ở services để trả đúng mã lỗi."""
from typing import Annotated, Literal

from fastapi import Path

MAX_MONEY = 1_000_000_000      # giá một đơn vị, đồng
MAX_ID = 2**63 - 1

CATEGORIES = ("Bát đĩa", "Nồi xoong", "Cốc chén", "Đồ nhựa", "Khác")
Category = Literal["Bát đĩa", "Nồi xoong", "Cốc chén", "Đồ nhựa", "Khác"]
PaidBy = Literal["cash", "transfer"]
PaymentMethod = Literal["cash", "transfer", "credit"]
RecordId = Annotated[int, Path(ge=1, le=MAX_ID)]
