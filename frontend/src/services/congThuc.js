import { apiClient } from './apiClient.js';

const root = '/cong-thuc';
const segment = value => encodeURIComponent(value === '.' || value === '..' ? value + ' ' : value);
const details = code => root + '/' + segment(code) + '/nguyen-lieu';

export const recipes = {
  list: (maMon, maSize, signal) => apiClient(root + '?' + new URLSearchParams({ maMon, maSize }), { signal }),
  ingredients: signal => apiClient(root + '/nguyen-lieu', { signal }),
  create: body => apiClient(root, { method: 'POST', body }),
  setStatus: (code, trangThai) => apiClient(root + '/' + segment(code) + '/trang-thai', { method: 'PATCH', body: { trangThai } }),
  addIngredient: (code, body) => apiClient(details(code), { method: 'POST', body }),
  editIngredient: (code, ingredient, body) => apiClient(details(code) + '/' + segment(ingredient), { method: 'PUT', body }),
  deleteIngredient: (code, ingredient) => apiClient(details(code) + '/' + segment(ingredient), { method: 'DELETE' }),
};
