const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const reportPath = `${apiBase}/api/bao-cao/phan-cong-theo-ca`;

async function request(path, options, fallbackMessage) {
  let response;
  try {
    response = await fetch(path, options);
  } catch (error) {
    throw new Error(fallbackMessage, { cause: error });
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.data == null) {
    const error = new Error(result?.error?.message ?? result?.message ?? fallbackMessage);
    error.code = result?.error?.code ?? result?.code;
    throw error;
  }
  return result;
}

export async function fetchShiftReport(tuNgay, denNgay) {
  const query = new URLSearchParams({ tuNgay, denNgay });
  const fallback = 'Không thể tải báo cáo. Kiểm tra kết nối và thử lại.';
  const result = await request(`${reportPath}?${query}`, undefined, fallback);
  if (!Array.isArray(result.data)) throw new Error(fallback);
  return result;
}

function assignmentPath(shift) {
  return `${reportPath}/${encodeURIComponent(shift)}/phan-cong`;
}

export async function fetchShiftAssignments(shift) {
  const { data } = await request(assignmentPath(shift), undefined, 'Không thể tải chi tiết phân công.');
  return data;
}

export async function saveShiftAssignment(shift, values, editing) {
  const path = assignmentPath(shift) + (editing
    ? `/${encodeURIComponent(editing.MaNV)}/${encodeURIComponent(editing.MaBan)}` : '');
  await request(path, {
    method: editing ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  }, 'Không thể lưu phân công. Kiểm tra kết nối và thử lại.');
}

export async function fetchShiftStaff() {
  const { data } = await request(`${reportPath}/nhan-vien-phuc-vu`, undefined, 'Không thể tải danh sách nhân viên phục vụ.');
  return data;
}

export async function createShift(values) {
  const { data } = await request(`${reportPath}/ca`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  }, 'Không thể tạo ca làm. Kiểm tra kết nối và thử lại.');
  return data;
}

export async function createShiftStaff(values) {
  const { data } = await request(`${reportPath}/nhan-vien-phuc-vu`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  }, 'Không thể thêm nhân viên phục vụ. Kiểm tra kết nối và thử lại.');
  return data;
}
