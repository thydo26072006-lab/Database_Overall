import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient.js';

const roles = [['phucVu', 'Phục vụ'], ['thuNgan', 'Thu ngân'], ['quanLy', 'Quản lý'],
  ['duocLapPhieuKho', 'Lập phiếu kho'], ['duocDuyetKho', 'Duyệt kho']];

export default function StaffContextBar({ onChange }) {
  const [role, setRole] = useState('phucVu');
  const [staff, setStaff] = useState([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiClient('/tham-chieu/nhan-vien-vai-tro', { signal: controller.signal }).then(setStaff).catch(error => {
      if (error.name !== 'AbortError') setError(error.message);
    });
    return () => controller.abort();
  }, [retry]);
  const options = staff.filter(person => person[role]);

  return (
    <div className="app-staff">
      {error ? <button className="kv-btn" type="button" title={error} onClick={() => { setError(''); setRetry(value => value + 1); }}>Tải lại nhân viên</button> : (
        <>
          <label>Vai trò
            <select value={role} onChange={event => { setRole(event.target.value); setSelected(''); onChange(null); }}>
              {roles.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select>
          </label>
          <label>Nhân viên thao tác
            <select value={selected} onChange={event => {
              setSelected(event.target.value);
              onChange(options.find(person => person.maNV === event.target.value) ?? null);
            }}>
              <option value="">Chọn nhân viên</option>
              {options.map(person => <option value={person.maNV} key={person.maNV}>{person.hoTen} ({person.maNV})</option>)}
            </select>
          </label>
        </>
      )}
    </div>
  );
}
