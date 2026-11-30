# Hệ thống quản lý gọi món và đặt món

Ứng dụng BTL2 môn Hệ cơ sở dữ liệu. React gọi một backend Express, dùng chung lược đồ và dữ liệu mẫu trên SQL Server.

| Thành phần | Nội dung |
| --- | --- |
| [frontend](frontend/) | Tổng quan, thực đơn và công thức, kho, khách hàng, khuyến mại, nhân viên, lịch làm việc, phòng bàn, thu ngân và báo cáo |
| [backend](backend/) | API Express cho các phân hệ, dùng chung một pool SQL Server |
| [database](database/) | Script hợp nhất Phần 1–2, dữ liệu mẫu, thủ tục, trigger, hai hàm và các ca kiểm tra SQL |
| [docs](docs/) | Thiết kế EERD, báo cáo, minh chứng và kịch bản demo |

## Luồng nghiệp vụ

| Màn hình | Đối tượng SQL Server |
| --- | --- |
| Danh mục món | usp_N1_ThemDanhMuc, usp_N2_CapNhatDanhMuc, usp_N3_XoaDanhMuc |
| Món và size | MON, SIZE_MON, trg_N2_Mon_TaoSizeMacDinh, trg_N2_Size_DungLoai, fn_N5_TonKhoDenThoiDiem |
| Tổng hợp phân công theo ca | usp_N3_TongHopPhanCongTheoCa, CA_LAM, LAM_VIEC, PHAN_CONG, NHAN_VIEN, PHUC_VU |
| Công thức và kho | CONG_THUC, CHI_TIET_CONG_THUC, HANG_HOA, PHIEU_KHO, usp_N2_GhiSoPhieuKho |
| Khách hàng, tích điểm và khuyến mại | KHACH_HANG, CHINH_SACH_DIEM, KHUYEN_MAI, COMBO, DIEU_KIEN_KM, AP_DUNG_KM |
| Nhân viên và lịch làm việc | NHAN_VIEN, v_N2_LuongNhanVien, CA_LAM, LAM_VIEC, PHAN_CONG |
| Phòng bàn và thu ngân | v_N1_TrangThaiBan, DON_HANG, CHI_TIET_DON_HANG, TIEU_HAO_DON_HANG, THANH_TOAN, HOA_DON, DANH_GIA |
| Báo cáo cuối ngày, kho và giá thực đơn | usp_N4_TongHopThucThuTheoNgay, THANH_TOAN, PHIEU_KHO, SIZE_MON |

Xem [tài liệu nộp bài](docs/README.md) và [phân công gốc](docs/PHAN_CONG.md).

## Chạy giao diện trên Windows

Chạy SQL Server và backend trước, sau đó mở giao diện React bằng Vite. Các lệnh dưới đây dùng PowerShell.

### 1. Tải mã nguồn và kiểm tra công cụ

```powershell
git clone --branch main https://github.com/thydo26072006-lab/Database_Overall.git
Set-Location .\Database_Overall
node --version
npm.cmd --version
Get-Command sqlcmd
```

- Cài Git, Node.js **22.12.0 trở lên** kèm npm và SQL Server **2022 trở lên**.
- Cài công cụ dòng lệnh SQL Server nếu dùng lệnh khởi tạo bên dưới. Có thể dùng SSMS theo [hướng dẫn cơ sở dữ liệu](database/README.md#chạy-bằng-ssms).
- Windows Authentication cần **ODBC Driver 18 for SQL Server**. Tài khoản Windows chạy ứng dụng cần quyền kết nối CSDL, còn tài khoản chạy script khởi tạo cần quyền tạo CSDL.
- Nếu PowerShell báo không tìm thấy Node hoặc npm, cài Node.js, mở PowerShell mới và chạy lại hai lệnh kiểm tra. Trên Windows, dùng `npm.cmd` để gọi npm trực tiếp.

### 2. Tạo cơ sở dữ liệu mẫu

Từ thư mục gốc đã clone, thay `localhostSQLEXPRESS` bằng tên instance bạn dùng trong SSMS, rồi chạy:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File '.\database\Khoi_Tao_Du_Lieu_Demo.ps1' -Instance 'localhost\SQLEXPRESS' -TrustServerCertificate
```

Ghi lại giá trị `DB_NAME` ở dòng `Demo database is ready`. Mỗi lần chạy mặc định tạo một CSDL mẫu tên mới. Với CSDL demo đã tạo trước đây, xem [cách cập nhật](database/README.md#cập-nhật-csdl-demo-đã-tạo).

### 3. Cửa sổ PowerShell 1 — chạy backend

Từ thư mục gốc của repo, chạy:

```powershell
Set-Location .\backend
npm.cmd ci
if (!(Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
notepad.exe .env
```

Với Windows Authentication, điền các giá trị dưới đây. Thay tên CSDL và instance bằng thông tin ở bước 2. Chỉnh dòng có sẵn trong tệp để mỗi biến chỉ xuất hiện một lần.

```dotenv
APP_PORT=3001
DB_NAME=BTL2_P3_DEMO
DB_AUTH=windows
DB_INSTANCE=localhost\SQLEXPRESS
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
CORS_ORIGIN=http://127.0.0.1:5173,http://localhost:5173
```

Nếu dùng tài khoản SQL qua TCP, chọn `DB_AUTH=sql` và điền `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` theo [tệp mẫu backend](backend/.env.example). Lưu thông tin đăng nhập trong tệp cục bộ `backend/.env`.

Lưu tệp, chạy lệnh sau và giữ cửa sổ này mở:

```powershell
npm.cmd start
```

### 4. Cửa sổ PowerShell 2 — chạy frontend

Mở cửa sổ PowerShell mới tại thư mục gốc repo. Kiểm tra backend, sau đó cài và chạy frontend:

```powershell
Invoke-RestMethod 'http://127.0.0.1:3001/api/health' | ConvertTo-Json -Compress
Set-Location .\frontend
npm.cmd ci
if (!(Test-Path -LiteralPath .env.local)) {
    Copy-Item -LiteralPath .env.example -Destination .env.local
}
npm.cmd run dev -- --port 5173 --strictPort
```

API health cần trả `{"data":{"status":"ok","database":"connected"}}`. Giữ cửa sổ Vite chạy và mở **http://127.0.0.1:5173/** trong trình duyệt.

Tệp `frontend/.env.local` mặc định dùng các giá trị dưới đây. Nếu đổi `APP_PORT` của backend, cập nhật cổng trong `VITE_API_PROXY_TARGET` và khởi động lại Vite.

```dotenv
VITE_API_BASE_URL=
VITE_API_PROXY_TARGET=http://127.0.0.1:3001
```

### 5. Kiểm tra giao diện và xem bản build

- **Tổng quan** hiển thị trạng thái kết nối SQL Server và các số liệu.
- **Thực đơn → Món và size** hiển thị số phần ước tính pha được theo công thức và tồn nguyên liệu.
- **Báo cáo → Phân công theo ca** có dữ liệu mẫu ngày **13/11/2026**.
- **Bán hàng → Phòng bàn → Mở tại POS** mở đúng bàn. Chọn nhân viên đã có ca và phân công hợp lệ, hoặc dùng **Tạo nhanh ca và phân công** trên bản demo.

Để xem bản build, giữ backend chạy. Dừng Vite dev bằng `Ctrl+C` rồi chạy trong `frontend/`:

```powershell
npm.cmd run build
npm.cmd run preview -- --port 4173 --strictPort
```

Mở **http://127.0.0.1:4173/**. Địa chỉ GitHub Pages của repo là [trang mở demo](https://thydo26072006-lab.github.io/Database_Overall/). Nút mở ứng dụng dùng tunnel đang hoạt động trong buổi demo.

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Backend báo không kết nối được SQL Server | Kiểm tra dịch vụ SQL Server, tên instance, tên CSDL, phương thức xác thực và ODBC Driver 18 nếu dùng Windows Authentication. |
| Giao diện báo mất kết nối dữ liệu | Mở `/api/health` qua cổng frontend. Nếu URL trực tiếp trên cổng backend hoạt động, kiểm tra `VITE_API_PROXY_TARGET` rồi khởi động lại Vite. |
| Báo cổng đang được sử dụng | Dừng tiến trình cũ hoặc chọn cổng còn trống. Khi đổi cổng backend, cập nhật proxy; khi đổi cổng frontend, mở đúng URL Vite in ra. |
| GitHub Pages báo “Demo chưa mở” | Mở UI local bằng cổng Vite, hoặc dùng lại trang Pages khi tunnel của buổi demo đang chạy. |

## Chạy kiểm thử tích hợp

Dùng `DB_NAME=BTL2_P3_DEMO` hoặc CSDL mẫu có tên do script khởi tạo sinh ra, dừng backend đang chạy trên `APP_PORT`, sau đó chạy:

```powershell
Set-Location './backend'
npm.cmd test
```

Bộ kiểm thử tự khởi động backend, kiểm tra các luồng danh mục, món và size, báo cáo, phân công, tạo ca, thêm nhân viên và `/api/health`. Sau đó bộ kiểm thử tự dọn dữ liệu thử và đóng kết nối SQL.

Để kiểm thử đầy đủ Mức 2, dùng một CSDL mẫu mới có tên bắt đầu bằng `BTL2_P3_DEMO_L2_VERIFY_`. Luồng POS tạo giao dịch đã ghi sổ trong CSDL thử. Ví dụ từ thư mục gốc, với Windows Auth:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File './database/Khoi_Tao_Du_Lieu_Demo.ps1' -Instance 'localhost\SQLEXPRESS' -DatabaseName 'BTL2_P3_DEMO_L2_VERIFY_LOCAL' -TrustServerCertificate
Set-Location './backend'
$env:DB_NAME='BTL2_P3_DEMO_L2_VERIFY_LOCAL'
npm.cmd run test:level2
```
