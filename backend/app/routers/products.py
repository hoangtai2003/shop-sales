"""Gợi ý sản phẩm khi bán và màn Sản phẩm."""
from typing import Annotated

from fastapi import APIRouter, Query

from app.schemas import MAX_MONEY, RecordId
from app.schemas.products import CatalogItem, ProductEdit, ProductMerge, ProductSuggestion
from app.services import products

router = APIRouter(tags=["Sản phẩm"])


@router.get("/products", response_model=list[ProductSuggestion])
def suggest_products(q: str = Query("", max_length=200), price: Annotated[int | None, Query(ge=1, le=MAX_MONEY)] = None):
    return products.suggest(q, price)


@router.get("/catalog", response_model=list[CatalogItem])
def list_catalog(q: str = Query("", max_length=200)):
    return products.catalog(q)


@router.patch("/products/{product_id}", response_model=CatalogItem)
def edit_product(product_id: RecordId, body: ProductEdit):
    return products.edit(product_id, body)


@router.post("/products/{product_id}/merge", response_model=CatalogItem)
def merge_product(product_id: RecordId, body: ProductMerge):
    """Gộp product_id vào target_id; target_id được giữ lại."""
    return products.merge(product_id, body.target_id)
