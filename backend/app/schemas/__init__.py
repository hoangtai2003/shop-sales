"""Kiểu dùng chung. Quy tắc nghiệp vụ kiểm tra ở services để trả đúng mã lỗi."""
from typing import Annotated, Literal

from fastapi import Path

MAX_MONEY = 99_999_999         # giá một đơn vị, đồng (SRS 4.8)
MAX_ID = 2**63 - 1

CATEGORIES = ("Bát đĩa", "Nồi xoong", "Cốc chén", "Đồ nhựa", "Khác")
Category = Literal["Bát đĩa", "Nồi xoong", "Cốc chén", "Đồ nhựa", "Khác"]
PaidBy = Literal["cash", "transfer"]
PaymentMethod = Literal["cash", "transfer", "credit"]
RecordId = Annotated[int, Path(ge=1, le=MAX_ID)]
