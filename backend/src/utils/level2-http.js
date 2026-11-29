export const id = value => typeof value === 'string' && /^[-A-Za-z0-9_]{1,30}$/.test(value);
export const integer = (value,min=0,max=2147483647) => Number.isInteger(value) && value >= min && value <= max;
export function validStaffContact(contact) {
  const { loai, giaTri } = contact ?? {};
  if (typeof giaTri !== 'string') return false;
  if (loai === 'SDT') return /^\+?\d{8,19}$/.test(giaTri);
  return loai === 'Email' && giaTri.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(giaTri) &&
    giaTri === giaTri.toLowerCase();
}
export const vnNow = "CONVERT(datetime2(0),SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'SE Asia Standard Time')";
export const error = (res,status,code,message) => res.status(status).json({error:{code,message}});
export const invalid = (res,message='Kiểm tra lại dữ liệu đã nhập.') => error(res,400,'INVALID_INPUT',message);
export function problem(number,message) {return Object.assign(new Error(message),{number});}
export function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const d = new Date(value+'T00:00:00Z');
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10)===value;
}
export const time = value => typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export function localTime(value){
  if(typeof value!=='string'||!date(value.slice(0,10))||value[10]!=='T'||!time(value.slice(11,16)))return null;
  if(value.length===16)return value+':00';
  return /^:[0-5]\d$/.test(value.slice(16))?value:null;
}
export const atomic = body => `SET XACT_ABORT ON; BEGIN TRY BEGIN TRAN;
  ${body}
  COMMIT; END TRY BEGIN CATCH IF XACT_STATE()<>0 ROLLBACK; THROW; END CATCH;`;
