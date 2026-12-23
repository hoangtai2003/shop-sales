"""Kết nối PostgreSQL, transaction, tự chạy lại khi khóa chéo nhau."""
import uuid
from contextlib import contextmanager

from psycopg import Connection, errors
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app import version
from app.utils.dates import TIMEZONE

MAX_RETRIES = 3
_pool: ConnectionPool | None = None


class Retry(Exception):
    """Dữ liệu vừa bị máy khác đổi giữa chừng, cần chạy lại cả transaction."""


# UniqueViolation: máy khác vừa ghi cùng tên; chạy lại thì thấy bản ghi của họ
RETRYABLE = (Retry, errors.DeadlockDetected, errors.SerializationFailure, errors.UniqueViolation)


def open_pool(url: str) -> None:
    global _pool
    _pool = ConnectionPool(
        url, min_size=2, max_size=10, timeout=5, open=False, check=ConnectionPool.check_connection,
        # Phiên làm việc theo giờ Việt Nam, nên current_date chính là ngày bán hàng (BR-11)
        kwargs={"autocommit": True, "row_factory": dict_row, "options": f"-c timezone={TIMEZONE}"},
    )
    _pool.open(wait=False)


def close_pool() -> None:
    if _pool:
        _pool.close()


@contextmanager
def read():
    """Mọi câu đọc trong khối này thấy cùng một thời điểm, nên các số tổng luôn khớp nhau."""
    with _pool.connection() as cx, cx.transaction():
        cx.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        yield cx


def write(action):
    """Chạy action(cx) trọn trong một transaction; khóa chéo nhau thì tự chạy lại tối đa 3 lần."""
    for attempt in range(MAX_RETRIES + 1):
        try:
            with _pool.connection() as cx, cx.transaction():
                result = action(cx)
            break
        except RETRYABLE:
            if attempt == MAX_RETRIES:
                raise
    version.bump()
    return result


def lock_key(cx: Connection, idempotency_key: uuid.UUID) -> None:
    """Hai lần gửi cùng khóa phải xếp hàng, nên lần sau thấy bản ghi của lần trước (NFR-03)."""
    cx.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (str(idempotency_key),))
