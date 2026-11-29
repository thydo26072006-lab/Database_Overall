import { apiClient } from './apiClient.js';

const root = '/kho';
const goods = root + '/hang-hoa';
const vouchers = root + '/phieu-kho';
const path = (base, code) => base + '/' + encodeURIComponent(code);
const timeQuery = value => value ? '?' + new URLSearchParams({ denThoiDiem: value }) : '';
export const stock = {
  goods: (when, signal) => apiClient(goods + timeQuery(when), { signal }),
  ledger: (code, when, signal) => apiClient(path(goods, code) + '/the-kho' + timeQuery(when), { signal }),
  saveGood: (body, code) => apiClient(code ? path(goods, code) : goods, { method: code ? 'PUT' : 'POST', body }),
  vouchers: signal => apiClient(vouchers, { signal }),
  detail: (code, signal) => apiClient(path(vouchers, code), { signal }),
  staff: signal => apiClient('/tham-chieu/nhan-vien-vai-tro', { signal }),
  saveVoucher: (body, code) => apiClient(code ? path(vouchers, code) : vouchers, { method: code ? 'PUT' : 'POST', body }),
  cancel: code => apiClient(path(vouchers, code) + '/huy', { method: 'PATCH' }),
  post: (code, nguoiDuyet) => apiClient(path(vouchers, code) + '/ghi-so', { method: 'POST', body: { nguoiDuyet } }),
};
