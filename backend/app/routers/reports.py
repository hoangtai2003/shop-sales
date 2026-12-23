"""Hôm nay và Báo cáo."""
from fastapi import APIRouter

from app.schemas.reports import Period, ReportOut, TodayOut
from app.services import reports

router = APIRouter(tags=["Số liệu"])


@router.get("/today", response_model=TodayOut)
def get_today():
    return reports.today()


@router.get("/reports", response_model=ReportOut)
def get_report(period: Period = "today"):
    return reports.report(period)
