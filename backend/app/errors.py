"""Lỗi trả về cho giao diện: code để xử lý, message tiếng Việt để hiện cho người bán (thiết kế, mục 3)."""


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, **extra):
        super().__init__(message)
        self.status = status
        self.body = {"code": code, "message": message, **extra}


def not_found() -> ApiError:
    return ApiError(404, "NOT_FOUND", "Không tìm thấy, hãy tải lại trang.")


def invalid(message: str, code: str = "INVALID_INPUT") -> ApiError:
    return ApiError(422, code, message)


def money(amount: int) -> str:
    return f"{amount:,}".replace(",", ".")
