"""Cấu hình đọc từ tệp backend/.env; biến môi trường có sẵn thì được ưu tiên."""
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parents[1] / ".env")


def database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("Chưa đặt DATABASE_URL trong tệp .env, xem README.md.")
    return url
