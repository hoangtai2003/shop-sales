# Sổ bán hàng: giao diện

React + Vite. Cần Node.js 22 trở lên. Các lệnh dưới đây chạy trong PowerShell, tại thư mục `frontend`.

## Khi viết code

Chạy backend trước (xem `backend/README.md`), rồi:

```powershell
npm install
npm run dev
```

Mở http://localhost:5173. Các đường dẫn `/api` được chuyển sang backend ở cổng 8000; backend ở chỗ khác thì đặt `$env:API_URL`.

## Khi dùng thật

```powershell
npm run build
```

Lệnh này tạo thư mục `dist`. FastAPI tự phục vụ thư mục đó, nên chỉ cần chạy backend rồi mở http://127.0.0.1:8000. Lần đầu có `dist` thì phải khởi động lại backend.

## Cấu trúc

- `src/App.jsx`: khung trang, menu, các đường dẫn, dải báo mất kết nối.
- `src/api/`: gọi API và theo dõi kết nối.
- `src/pages/`: sáu màn hình, mỗi màn một thư mục. Phần tính tiền ở `Sell/order.js`, phần lưu đơn an toàn khi mất mạng ở `Sell/saveOrder.js`.
- `src/components/`: ô tiền, bàn phím số, nút chọn, biểu đồ.
- `src/hooks/`: đơn đang nhập dở (`useDraft`), tự tải lại (`useVersion`).
- `src/styles/`: màu và chữ ở `tokens.css`; bố cục đổi ở bề ngang 900 px, menu có logo dài từ 1200 px.

## Kiểm thử

```powershell
npm test
```

Kiểm thử trong Chrome **ghi đơn thật** vào cơ sở dữ liệu, nên phải chạy backend với một cơ sở dữ liệu để thử, build giao diện, rồi chỉ rõ địa chỉ:

```powershell
$env:E2E_URL = "http://127.0.0.1:8000"
npm run test:e2e
```
