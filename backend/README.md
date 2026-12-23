# Sổ bán hàng: API

Cần Python 3.12 và PostgreSQL 14 trở lên. Các lệnh dưới đây chạy trong PowerShell, tại thư mục `backend`.

## Cài đặt lần đầu

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
createdb -U postgres so_ban_hang
psql -U postgres -d so_ban_hang -f migrations/001_init.sql -f migrations/002_cost_first_set_at.sql
Copy-Item .env.example .env   # rồi mở .env, điền mật khẩu
```

## Chạy

```powershell
uvicorn app.main:app --port 8000
```

Mở http://127.0.0.1:8000/api/docs để xem và gọi thử từng đường dẫn.

Nếu đã build giao diện (`npm run build` trong `frontend`), mở http://127.0.0.1:8000 là dùng được. Đặt `FRONTEND_DIST` nếu thư mục `dist` nằm chỗ khác.

- Chỉ chạy **một** tiến trình, không dùng `--workers`: số đếm của `/api/version` nằm trong bộ nhớ.
- API chưa có đăng nhập. Chỉ để nghe ở 127.0.0.1; khi đưa lên máy chủ phải đi qua Nginx có HTTPS và mật khẩu chung (NFR-01).

## Cấu trúc

- `app/routers/`: nhận request, gọi service, trả JSON.
- `app/schemas/`: dữ liệu gửi lên và trả về.
- `app/services/`: quy tắc nghiệp vụ (BR) và câu SQL.
- `app/utils/`: chuẩn hóa tên, ngày giờ Việt Nam.
- `migrations/`: các tệp SQL, chạy lần lượt theo số thứ tự, mỗi tệp đúng một lần.

## Kiểm thử

Bộ kiểm thử **xóa sạch** cơ sở dữ liệu được chỉ định, nên tên cơ sở dữ liệu phải bắt đầu bằng `test_`.

```powershell
createdb -U postgres test_sbh
$env:TEST_DATABASE_URL = "host=127.0.0.1 dbname=test_sbh user=postgres password=..."
pytest
```
