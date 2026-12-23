"""Chuẩn hóa tên sản phẩm và tên khách (BR-12, BR-13)."""
import unicodedata

from app.errors import invalid

MAX_NAME = 100   # SRS 4.8


def clean(text: str | None) -> str:
    """Bỏ khoảng trắng thừa và ký tự không nhìn thấy; giữ nguyên dấu và chữ hoa."""
    text = unicodedata.normalize("NFC", text or "")
    return " ".join("".join(c for c in text if c.isprintable() or c.isspace()).split())


def clean_name(text: str | None) -> str:
    name = clean(text)
    if len(name) > MAX_NAME:
        raise invalid(f"Tên dài quá {MAX_NAME} chữ.")
    return name


def key(text: str | None) -> str:
    """Để so trùng: chữ thường, GIỮ dấu."""
    return clean(text).lower()


def search(text: str | None) -> str:
    """Để tìm và gợi ý: chữ thường, bỏ dấu."""
    text = unicodedata.normalize("NFD", key(text))
    return "".join(c for c in text if not unicodedata.combining(c)).replace("đ", "d")


def like(text: str) -> str:
    """Mẫu LIKE 'có chứa', coi % và _ người dùng gõ là chữ thường."""
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
