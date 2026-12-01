async function call(path='', method='GET', body, signal) {
  const response = await fetch('/api/cong-thuc'+path,{method,signal,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  if(response.status===204) return;
  const result=await response.json();
  if(!response.ok){const e=new Error(result.error?.message??'Lỗi API');e.code=result.error?.code;throw e;}
  return result.data;
}
const enc=encodeURIComponent;
export const recipes={
  items:signal=>call('/mon-size','GET',undefined,signal),
  list:(maMon,maSize,signal)=>call('?'+new URLSearchParams({maMon,maSize}),'GET',undefined,signal),
  ingredients:signal=>call('/nguyen-lieu','GET',undefined,signal),
  create:body=>call('','POST',body),
  setStatus:(id,trangThai)=>call('/'+enc(id)+'/trang-thai','PATCH',{trangThai}),
  addIngredient:(id,body)=>call('/'+enc(id)+'/nguyen-lieu','POST',body),
  editIngredient:(id,hh,body)=>call('/'+enc(id)+'/nguyen-lieu/'+enc(hh),'PUT',body),
  deleteIngredient:(id,hh)=>call('/'+enc(id)+'/nguyen-lieu/'+enc(hh),'DELETE')
};