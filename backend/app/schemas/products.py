"""Sản phẩm: dữ liệu gửi lên và trả về."""
from typing import Annotated

from pydantic import BaseModel, Field, StrictInt

from app.schemas import MAX_ID, Category


class ProductEdit(BaseModel):
    """Chỉ gửi các trường cần sửa."""
    name: str | None = None
    category: Category | None = None
    sale_price: StrictInt | None = None
    cost_price: StrictInt | None = None


class ProductMerge(BaseModel):
    target_id: Annotated[StrictInt, Field(ge=1, le=MAX_ID)]   # sản phẩm được giữ lại


class ProductSuggestion(BaseModel):
    """Gợi ý khi bán, không có giá gốc (FR-39)."""
    id: int
    name: str
    category: Category
    sale_price: int


class CatalogItem(ProductSuggestion):
    cost_price: int | None
    cost_correctable: bool                  # đang trong ngày nhập giá gốc đầu tiên: sửa giá gốc sẽ tính lại đơn đã bán (BR-10)
    quantity_sold: int
