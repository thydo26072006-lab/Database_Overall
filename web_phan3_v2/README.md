# Ứng dụng Phần 3 — Phiên bản Tối giản (`web_phan3_v2`)

Giao diện Phần 3 của bản tổng hợp logic mới, kết nối với CSDL tạo từ `Bao_cao_SEMI_F/BTL_DATABASE_FULL_CODE.sql`.

1. **Danh mục món (`/danh-muc-mon`) — Yêu cầu 1:**
   - Gọi bộ thủ tục Phần 2.1 (`usp_N1_ThemDanhMuc`, `usp_N2_CapNhatDanhMuc`, `usp_N3_XoaDanhMuc`) và Trigger 1 (`trg_N1_DanhMuc_KhongChuTrinh`).
   - Cột món–size đang bán lấy số liệu từ `fn_N5_DemLuaChonTheoDanhMuc`, gồm các cấp danh mục con.
2. **Món và size (`/mon-va-size`) — Yêu cầu 2:**
   - Thực thi trực tiếp DML lên `MON` và `SIZE_MON` để kích hoạt Nhóm Trigger 2 (`trg_N2_Mon_TaoSizeMacDinh`, `trg_N2_Size_DungLoai`).
   - Hỗ trợ chọn đủ 4 size `S / M / L / TC` để demo trực tiếp Trigger chặn sai loại (`51213`) ngay trên giao diện.
   - Bánh quy `BANH_QUY` có loại `DoAn` và chỉ dùng quy cách `TC`, với công thức mẫu `CT_BANH_QUY_TC`.
   - Mục **Công thức và định lượng** gọi bộ thủ tục thêm, sửa, xóa chi tiết của Người 5. Định lượng hỗ trợ 6 chữ số thập phân. Hai trigger công thức trả mã lỗi `51410`–`51414`.
3. **Phân công theo ca (`/phan-cong-theo-ca`) — Yêu cầu 3:**
   - Gọi Thủ tục 1 (`usp_N3_TongHopPhanCongTheoCa`).
   - Có sẵn nút **`+ Thêm nhân viên`** và **`+ Tạo ca làm`** ngay đầu trang, cùng nút **`+ Thêm nhân viên vào ca`** (chọn nhân viên sẵn có hoặc tạo nhanh nhân viên mới & xếp vào ca) và quản lý phân công bàn trực tiếp trong từng ca.
4. **Thông tin nhân viên (`/nhan-vien`)** quản lý hồ sơ, vai trò và giới hạn số bàn. Backend kiểm tra hồ sơ với lịch và phân công đang có khi cập nhật hoặc xóa.

## Cấu trúc thư mục
- `backend/` dùng Express và `mssql`, cổng mặc định `3002`. API công thức dùng chung backend này.
- `frontend/` dùng React và Vite, cổng mặc định `5175`. Vite chuyển toàn bộ `/api` sang cổng `3002`.
- `database/01_Trigger_BoSung_NhanSu.sql` là script tùy chọn để minh họa thêm các kiểm tra nhân sự trực tiếp trong SQL Server. Ứng dụng có thể chạy từ CSDL vừa được tạo bằng file tổng hợp.

## Cách chạy nhanh (PowerShell)
Chạy file SQL tổng hợp trong SSMS ở chế độ SQLCMD. Đặt `DB_NAME` trong `backend/.env` trùng tên CSDL đã tạo, ví dụ `BTL2_SEMIF_LOGIC_20261207`. Nếu chưa có `.env`, tạo từ `.env.example` và kiểm tra `DB_INSTANCE`. Sau khi đổi `DB_NAME`, khởi động lại backend. Tên CSDL thật hiển thị trên trang Tổng quan.

```powershell
# Backend (cổng 3002)
Set-Location 'D:\Database_Overall\web_phan3_v2\backend'
npm.cmd install
npm.cmd start

# Frontend (cổng 5175) ở cửa sổ khác
Set-Location 'D:\Database_Overall\web_phan3_v2\frontend'
npm.cmd install
npm.cmd run dev
```

Mở `http://127.0.0.1:5175`. Để kiểm thử tích hợp, tạo một CSDL riêng từ cùng file tổng hợp với tên có dạng `BTL2_SEMIF_UI_VERIFY_<hậu tố>`. Trong cửa sổ PowerShell dành riêng cho test, đặt `$env:DB_NAME` bằng tên CSDL đó, vào thư mục `backend` và chạy `npm.cmd test`.

## Xem trên GitHub Pages

Bản xem tại `https://thydo26072006-lab.github.io/Database_Overall/phan3/` dùng dữ liệu mẫu chỉ đọc cho Tổng quan, Danh mục món, Món và size, Công thức, Phân công theo ca và Thông tin nhân viên. Các thử nghiệm ghi dữ liệu chạy bằng Express và SQL Server theo hướng dẫn phía trên.

Từ thư mục `frontend/`, build bản GitHub Pages với `$env:VITE_PAGES_DEMO = 'true'` rồi chạy `npm.cmd run build -- --base=/Database_Overall/phan3/`. Nội dung `dist/` được xuất bản vào `phan3/` trên nhánh `gh-pages`. Xóa biến `VITE_PAGES_DEMO` khỏi phiên PowerShell trước khi build bản kết nối API trực tiếp.
