"""Số đếm thay đổi cho GET /version (NFR-02).
Nằm trong bộ nhớ nên chỉ chạy MỘT tiến trình. Kèm mã phiên chạy: máy chủ khởi động lại thì giá trị chắc chắn khác trước."""
import threading
import uuid

_session = uuid.uuid4().hex[:8]
_count = 0
_lock = threading.Lock()


def bump() -> None:
    global _count
    with _lock:
        _count += 1


def current() -> str:
    return f"{_session}-{_count}"
