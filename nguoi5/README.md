# Cập nhật phần Người 5
- Truy vấn 4: thống kê tiêu hao nguyên liệu theo kỳ, chia món mua/tặng/topping.
- Truy vấn 5: khuyến mãi có ngân sách hữu hạn và số tiền giảm đã chốt đạt/vượt ngân sách; hai truy vấn con lồng nhau.
- Hàm 1: `dbo.fn_N5_TinhTongTienHang` (IF, WHILE), trả tổng trước giảm giá.
- Hàm 2 và demo Hàm 2 giữ nguyên.
- `06_Demo_Ham_1_ban_giao.sql`: Người 3 nhận demo, chạy trên seed chung, tự hoàn tác.
- SQL tổng hợp đã đồng bộ. Với database cũ, chạy 03_Ham_1.sql để tạo hàm mới; không cần xóa hàm cũ nếu còn phụ thuộc.
- Seed chung không giữ giao dịch thanh toán sau demo, nên truy vấn 4/5 có thể rỗng. Dùng dữ liệu giao dịch hợp lệ để minh họa; truy vấn 4 có thể dùng `usp_N4_ChuanBiDuLieuBaoCao` trong transaction rồi rollback.
- Tài liệu/lưu đồ và script Python giải thích cũ trong thư mục này thuộc phiên bản trước, chưa cập nhật.
