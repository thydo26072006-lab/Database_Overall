# BTL3 Người 5 – Quản lý công thức và định lượng (Yêu cầu 1 – bổ sung)
Tham khảo cách tổ chức BTL3_Nguoi3: giao diện React, API Express, script kiểm tra và tài liệu bàn giao. Không tạo CSDL riêng, không thay đổi EERD hay Trigger gốc. Backend dùng chung tại ../backend, bảo toàn ba nhóm API hiện có.

## Chạy thử
1. Node.js >=22.12, SQL Server đã nạp database/BTL2_SQL_TONG_HOP.sql theo database/README.md. Dùng bản CSDL demo, không dùng dữ liệu vận hành.
2. Tại backend: npm ci, sao chép .env.example thành .env nếu chưa có, điền cấu hình SQL Server, npm start (cổng 3001).
3. Terminal khác tại BTL3_Nguoi5: npm install rồi npm run dev. Mở http://127.0.0.1:5173. npm run build để kiểm tra build.
4. Chạy database/kiem_tra_trigger.sql trong thư mục này bằng SSMS, trên cùng CSDL. Các ca SQL được rollback bằng usp_FIX_Test.
5. Không có ảnh minh chứng thực thi kèm theo; cần chụp giao diện và SSMS khi chạy thật.

## Demo
Chọn TRA_SUA, size M: CT_TRA_SUA_M có trà 10 g, sữa 110 ml, đường 20 g. Tạo bản Nhap N5_CT_WEB với ngày 10/11/2026 đến 01/12/2026. Thử thêm HH_CONGCU (51414); thêm HH_TRA 10, sửa 12, xóa (hợp lệ); thêm lại HH_TRA rồi kích hoạt (51411). Để kiểm tra 51412, tạo nháp khác với khoảng 01/10/2026–02/10/2026, không có nguyên liệu, kích hoạt. UI cố ý cho chọn cả công cụ và kích hoạt công thức rỗng để SQL Server thực sự phát lỗi. Dùng CSDL demo riêng; các bản nháp tạo trên web được lưu thật, không tự rollback. Dựng lại CSDL demo theo hướng dẫn chung nếu cần lặp lại.

## Bàn giao
API /api/cong-thuc, dùng createRecipeRouter(createQuery()) và pool hiện có. Người 4 có thể tích hợp RecipePanel.jsx và services/congThuc.js thành màn hình riêng; component nhận item có maMon và sizes [{maSize}]. Ba thao tác thêm/sửa/xóa nguyên liệu gọi thủ tục bổ sung mục 2.1; trigger công thức vẫn kiểm tra nghiệp vụ. Không thay thế Yêu cầu 2 món-size. Giữ màn hình công thức riêng với màn hình Yêu cầu 2. Không bổ sung giao diện kho.

## Cập nhật CSDL đã có
Chạy `../nguoi5/07_Thu_tuc_CRUD_Cong_thuc.sql` trong SSMS trên CSDL demo đang dùng, rồi `../nguoi5/08_Demo_CRUD_Cong_thuc.sql`. Không chạy lại toàn bộ script tạo CSDL. Sau đó khởi động lại backend. Báo cáo mới: [Yêu cầu 1](BAO_CAO_MUC_3_1.md). Bảng điểm 2–2 là đề xuất, cần giảng viên duyệt.
