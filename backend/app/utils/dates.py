"""Ngày bán hàng theo giờ Việt Nam (BR-11) và các kỳ báo cáo (FR-21)."""
import datetime as dt
from zoneinfo import ZoneInfo

TIMEZONE = "Asia/Ho_Chi_Minh"   # db.py đặt cho mọi phiên làm việc, nên current_date trong SQL là ngày Việt Nam


def today(cx) -> dt.date:
    """Lấy theo đồng hồ của cơ sở dữ liệu, cùng nguồn với giờ bán."""
    return cx.execute("SELECT current_date AS d").fetchone()["d"]


def local_today() -> dt.date:
    """Ngày Việt Nam theo đồng hồ máy chủ, không cần hỏi cơ sở dữ liệu; chỉ dùng để báo cho giao diện."""
    return dt.datetime.now(ZoneInfo(TIMEZONE)).date()


def period_range(period: str, end: dt.date) -> tuple[dt.date, dt.date]:
    start = {"today": end, "7_days": end - dt.timedelta(days=6), "this_month": end.replace(day=1)}[period]
    return start, end


def each_day(start: dt.date, end: dt.date) -> list[dt.date]:
    return [start + dt.timedelta(days=n) for n in range((end - start).days + 1)]
