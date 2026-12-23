"""Ghi vết sửa, hủy, khôi phục, đổi giá, gộp (NFR-07)."""
import json

from psycopg import Connection
from psycopg.types.json import Jsonb


def record(cx: Connection, table: str, record_id: int, action: str, old: dict, new: dict | None = None) -> None:
    def pack(values):
        return None if values is None else Jsonb(values, dumps=lambda v: json.dumps(v, default=str, ensure_ascii=False))
    cx.execute("INSERT INTO audit_logs (table_name, record_id, action, old_values, new_values) VALUES (%s, %s, %s, %s, %s)",
               (table, record_id, action, pack(old), pack(new)))
