const businessCodes = new Set([51001,51002,51003,51004,51005,51006,51007,51008,51010,51201,51202,51203,51204,51205,51206,51210,51211,51212,51213,51301,51302,51303,51311,51312,51401,51402,51403,51404,51405,51410,51411,51412,51413,51414,51415,51416,51417,51420,51421,51422,51423,51424,51425,51426,51427,51428,51429,51430,51431,51432,51433,51440,51441,51442,51443,51444,51450,51451,51452,51453,51454,51455,51456,51457,51458,51459,51460]);
const notFound = new Set([51203, 51302, 51312]);
businessCodes.add(51406);
const invalid = new Set([51001,51002,51003,51004,51005,51006,51008,51201,51202,51204,51205,51206,51213,51301,51311,51412,51414,51421]);

export function sqlError(error) {
  const code = Number(error.number);
  if (businessCodes.has(code)) return { status: notFound.has(code) ? 404 : invalid.has(code) ? 422 : 409, code, message: error.message };
  if ([2601, 2627].includes(code)) return { status: 409, code, message: 'Dữ liệu đã tồn tại.' };
  if (code === 547) return { status: 409, code, message: 'Dữ liệu tham chiếu thiếu hoặc chưa thỏa điều kiện.' };
  return null;
}
