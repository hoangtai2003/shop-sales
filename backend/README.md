# Sổ bán hàng: API

Cần Python 3.12 và PostgreSQL 14 trở lên. Các lệnh dưới đây chạy trong PowerShell, tại thư mục `backend`.

## Chạy bằng Docker

Chỉ cần Docker Desktop, không phải cài Python, Node hay PostgreSQL. Chạy tại thư mục gốc của dự án (nơi có `compose.yaml`).

```powershell
Copy-Item .env.example .env   # rồi mở .env, đổi mật khẩu
docker compose up -d --build
```

Mở http://127.0.0.1:8000 để dùng, http://127.0.0.1:8000/api/docs để thử API.

- Xem log: `docker compose logs -f app`. Dừng: `docker compose down`.
- `docker compose down -v` **xóa luôn dữ liệu**.
- Khi sửa code backend: chạy `docker compose watch` để tự cập nhật.
- Migration chỉ tự chạy lúc tạo cơ sở dữ liệu lần đầu. Tệp thêm sau này phải chạy tay:
  `docker compose exec db psql -U postgres -d so_ban_hang -f /docker-entrypoint-initdb.d/<tên tệp>.sql`

## CI/CD

`.github/workflows/ci-cd.yml` chạy trên GitHub Actions:

- Mọi pull request và mọi lần đẩy lên `master`: kiểm thử giao diện, kiểm thử API, build Docker rồi thử bằng Chrome.
- Trên `master`, khi tất cả đều đạt: đưa đúng image vừa thử lên `ghcr.io/hoangtai2003/shop-sales`, gắn `latest` và mã commit đầy đủ.

Cập nhật máy đang chạy bằng image có sẵn: đặt `APP_IMAGE` trong `.env` (xem `.env.example`), rồi:

```powershell
git pull
docker compose pull app
# Có tệp migration mới thì chạy tay ở bước này, theo lệnh ở phần trên
docker compose up -d --no-build
```

Quay về bản cũ: đổi `latest` trong `APP_IMAGE` thành mã commit của bản đó, rồi chạy lại hai lệnh `docker compose`. Migration đã chạy thì không tự lùi lại.

Phần dưới đây dành cho cách chạy không dùng Docker.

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
