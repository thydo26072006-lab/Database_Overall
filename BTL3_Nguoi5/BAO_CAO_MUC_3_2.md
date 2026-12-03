> Tài liệu lịch sử trước khi chuyển sang Yêu cầu 1. Xem [bản hiện hành](BAO_CAO_MUC_3_1.md); không dùng tài liệu này để kê điểm Yêu cầu 2.

# 3.2. Quy trình quản lý công thức và định lượng – Yêu cầu 2 (bổ sung)

## Mô tả
Người quản lý chọn món và size đã có, xem các phiên bản công thức, tạo phiên bản nháp, thêm/xóa/cập nhật nguyên liệu và định lượng, kích hoạt hoặc ngừng công thức. Dữ liệu đọc từ MON, SIZE_MON, CONG_THUC, CHI_TIET_CONG_THUC, HANG_HOA. Không có nghiệp vụ ghi sổ kho.

## Lưu đồ
```mermaid
flowchart TD
 A[Chọn món và size] --> B[Xem công thức]
 B --> C[Thêm sửa xóa chi tiết hoặc đổi trạng thái]
 C --> D[Express gửi DML có tham số đến SQL Server]
 D --> E{Trigger và ràng buộc hợp lệ?}
 E -->|Có| F[Lưu và đọc lại dữ liệu]
 E -->|Không| G[Trả mã lỗi và thông báo]
 F --> B
 G --> B
```

## Trigger
- dbo.trg_N1_CongThuc_PhienBan: bảo vệ công thức đã dùng (51410), không chồng hiệu lực (51411), công thức kích hoạt phải có chi tiết (51412).
- dbo.trg_N1_ChiTietCongThuc_NguyenLieu: bảo vệ thành phần công thức đã dùng (51413), không dùng công cụ hoặc hàng ngừng sử dụng (51414), không để công thức kích hoạt rỗng (51412).
- CHECK định lượng dương, loại định lượng hợp lệ; khóa chính ghép chống trùng nguyên liệu. Không viết lại các Trigger của BTL2.

## Input / Output
Input: mã món, size, mã công thức, khoảng hiệu lực, mã hàng hóa, định lượng, loại định lượng và trạng thái. Output: danh sách phiên bản/chi tiết hoặc thông báo lỗi SQL. Backend trả 422 với mã 51410–51414; lỗi khóa/ràng buộc trả 409. Không gọi Trigger bằng EXEC.

## Minh chứng dự kiến
| Thao tác | Kết quả dự kiến |
|---|---|
| Xem CT_TRA_SUA_M | 10 g trà, 110 ml sữa, 20 g đường |
| Thêm/sửa/xóa HH_TRA trên bản nháp | Thành công |
| Thêm HH_CONGCU | 51414 |
| Kích hoạt bản nháp trùng hiệu lực | 51411 |
| Kích hoạt bản nháp rỗng ngoài khoảng hiệu lực | 51412 |

Cần bổ sung ảnh thực tế từ SSMS và giao diện sau khi chạy. Chưa xác nhận kết quả thực thi. Giữ hai Trigger món-size chính của Phần 2.2 và bổ sung minh họa công thức trong cùng Yêu cầu 2.
