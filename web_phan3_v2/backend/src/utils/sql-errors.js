const mappedErrors = new Map([
  // Yêu cầu 1: Thủ tục 2.1 + Trigger 1 trên DANH_MUC_MON
  [51001, [422, 'Mã danh mục không được để trống.']],
  [51002, [422, 'Tên danh mục không được để trống.']],
  [51003, [422, 'Tên danh mục vượt quá giới hạn 200 ký tự.']],
  [51004, [422, 'Mã danh mục chỉ chấp nhận tối đa 30 ký tự ASCII không dấu.']],
  [51005, [422, 'Mã danh mục cha không hợp lệ (tối đa 30 ký tự ASCII không dấu).']],
  [51006, [422, 'Danh mục không được là cha của chính nó.']],
  [51007, [409, 'Mã danh mục đã tồn tại.']],
  [51008, [422, 'Danh mục cha không tồn tại.']],
  [51010, [422, 'Không thể tạo vòng lặp cha – con giữa các danh mục.']],
  [51201, [422, 'Mã danh mục không được để trống.']],
  [51202, [422, 'Tên danh mục không hợp lệ hoặc vượt quá 200 ký tự.']],
  [51203, [404, 'Không tìm thấy danh mục cần cập nhật.']],
  [51204, [422, 'Danh mục không thể là cha của chính nó.']],
  [51205, [422, 'Không tìm thấy danh mục cha.']],
  [51206, [422, 'Mã danh mục hoặc mã cha không lưu nguyên vẹn trong VARCHAR(30).']],
  [51301, [422, 'Mã danh mục không hợp lệ.']],
  [51302, [404, 'Không tìm thấy danh mục cần xóa.']],
  [51303, [409, 'Không thể xóa danh mục đang có danh mục con hoặc món tham chiếu.']],

  // Yêu cầu 2: Nhóm Trigger 2 trên MON & SIZE_MON
  [51210, [422, 'Món mới phải ở trạng thái Ngừng bán. Cấu hình size rồi mới bật bán.']],
  [51211, [409, 'Không thể đổi loại món khi món vẫn còn cấu hình size.']],
  [51212, [409, 'Món đang bán phải có ít nhất một size đang bán.']],
  [51213, [422, 'Topping và bánh quy chỉ dùng size TC. Món khác chỉ dùng size S, M hoặc L.']],

  // Yêu cầu 3 + Nhân sự / Phân ca / Phân công
  [51311, [400, 'Nhập đủ khoảng ngày hợp lệ và ngày bắt đầu không sau ngày kết thúc.']],
  [51401, [409, 'Chỉ xếp ca cho nhân viên phục vụ đang làm việc và ngày ca từ ngày vào làm.']],
  [51402, [409, 'Nhân viên này đã có ca làm trùng giờ trong cùng ngày.']],
  [51403, [409, 'Không thể sửa/xóa ca hoặc phân công đã làm căn cứ giao dịch.']],
  [51404, [409, 'Không thể phân công nhân viên đã nghỉ việc.']],
  [51405, [409, 'Phân công vượt quá số bàn tối đa mỗi ca của nhân viên này.']],
  [51406, [409, 'Bàn đang tạm ngưng không thể nhận phân công mới.']],
  [51407, [409, 'Mã nhân viên đã tồn tại. Vui lòng chọn mã khác.']],
  [51408, [422, 'Ngày vào làm không được sau ngày ca làm đã xếp của nhân viên.']],
  [51409, [409, 'Nhân viên vẫn còn ca làm sau ngày nghỉ việc.']],
  [51410, [409, 'Không thể xóa nhân viên đã có lịch làm hoặc phân công ca.']],
  [51411, [422, 'Số bàn phụ trách tối đa phải lớn hơn 0 (hoặc để trống nếu không giới hạn).']],

  // Lỗi ràng buộc SQL Server chuẩn
  [2601, [409, 'Dữ liệu bị trùng lặp (vi phạm ràng buộc duy nhất).']],
  [2627, [409, 'Mã hoặc khóa dữ liệu đã tồn tại.']],
  [547, [409, 'Vi phạm ràng buộc khóa ngoại hoặc điều kiện kiểm tra dữ liệu.']],
]);

export function mapSqlError(error) {
  const code = Number(error?.number);
  if (!Number.isFinite(code)) return null;
  const entry = mappedErrors.get(code);
  if (!entry) return null;
  const [status, fallbackMessage] = entry;
  return {
    status,
    code,
    message: fallbackMessage || error.message,
  };
}

export function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}
