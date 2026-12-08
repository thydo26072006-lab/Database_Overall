import { apiRequest } from './api.js';

const root = '/cong-thuc';

function recipePath(recipeCode) {
  return `${root}/${encodeURIComponent(recipeCode)}`;
}

export const recipes = {
  list(maMon, maSize, signal) {
    return apiRequest(`${root}?${new URLSearchParams({ maMon, maSize })}`, { signal });
  },
  ingredients(signal) {
    return apiRequest(`${root}/nguyen-lieu`, { signal });
  },
  create(body) {
    return apiRequest(root, { method: 'POST', body });
  },
  setStatus(recipeCode, trangThai) {
    return apiRequest(`${recipePath(recipeCode)}/trang-thai`, { method: 'PATCH', body: { trangThai } });
  },
  addIngredient(recipeCode, body) {
    return apiRequest(`${recipePath(recipeCode)}/nguyen-lieu`, { method: 'POST', body });
  },
  editIngredient(recipeCode, ingredientCode, body) {
    return apiRequest(`${recipePath(recipeCode)}/nguyen-lieu/${encodeURIComponent(ingredientCode)}`, {
      method: 'PUT',
      body,
    });
  },
  deleteIngredient(recipeCode, ingredientCode) {
    return apiRequest(`${recipePath(recipeCode)}/nguyen-lieu/${encodeURIComponent(ingredientCode)}`, {
      method: 'DELETE',
    });
  },
};
