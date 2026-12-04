# Phần 3 – Yêu cầu 1 (bổ sung): quản lý nguyên liệu trong công thức
Người 5 thực hiện màn hình riêng; không thay đổi màn hình quản lý danh mục của Người 1 hoặc màn hình món-size Yêu cầu 2.

## Liên kết mục 2.1
| Thao tác | Thủ tục |
|---|---|
| Thêm nguyên liệu | dbo.usp_N5_ThemChiTietCongThuc |
| Cập nhật định lượng và loại định lượng | dbo.usp_N5_CapNhatChiTietCongThuc |
| Xóa nguyên liệu | dbo.usp_N5_XoaChiTietCongThuc |

Ba thủ tục ghi trên cùng bảng CHI_TIET_CONG_THUC, kiểm tra đầu vào, TRY/CATCH và chuyển lỗi về backend. Mã SQL: [07_Thu_tuc_CRUD_Cong_thuc.sql](../nguoi5/07_Thu_tuc_CRUD_Cong_thuc.sql). Đầu vào: mã công thức, mã hàng hóa; thêm/sửa có định lượng và loại định lượng. Đầu ra: affected=1 hoặc lỗi. Trigger hiện có tự kiểm tra tính hợp lệ, không thay thế thủ tục.

## Quy trình
Chọn món-size → xem phiên bản và chi tiết từ CSDL → chọn thêm/sửa/xóa nguyên liệu → API Express gọi EXEC thủ tục tương ứng bằng tham số → SQL Server kiểm tra ràng buộc và trigger → trả kết quả hoặc lỗi → giao diện tải lại danh sách.

Tạo phiên bản và đổi trạng thái là chức năng hỗ trợ, vẫn dùng DML trực tiếp; phạm vi CRUD tính điểm là chi tiết nguyên liệu. Giữ màn hình riêng với Yêu cầu 2.

## Demo dự kiến
Tạo phiên bản nháp mới cho TRA_SUA/M. Thêm HH_TRA 10 g, sửa 12 g, xóa; kiểm tra dữ liệu sau từng thao tác. Thử thêm HH_CONGCU (51414), thêm trùng (2627), định lượng 0 (51520), tạo công thức có TuLuc > DenLuc (web: 400 INVALID_RECIPE; SQL: CHECK 547), xóa dòng không tồn tại (51521). Chạy [08_Demo_CRUD_Cong_thuc.sql](../nguoi5/08_Demo_CRUD_Cong_thuc.sql) trên CSDL thử; các ca SQL tự rollback. Thao tác trên web lưu thật, dùng CSDL demo. Chụp ảnh thực tế khi chạy; chưa xác nhận thực thi.

## Phân công đề xuất
Yêu cầu 1: Người 1 quản lý danh mục, Người 5 quản lý chi tiết công thức (2 điểm/người theo bảng kê 4 điểm, chờ giảng viên duyệt). Yêu cầu 2 và 3 giữ nguyên. Không thay đổi phân công điểm Phần 2 đã có.

Ca kiểm tra khoảng hiệu lực thuộc thao tác tạo phiên bản công thức hỗ trợ, không phải ca kiểm thử trực tiếp ba thủ tục CRUD chi tiết. Backend chặn ngày đảo trước khi gửi SQL.
