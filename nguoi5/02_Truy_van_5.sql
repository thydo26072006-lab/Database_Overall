/* Người 5 — Truy vấn 5: tìm khuyến mãi đã dùng hết ngân sách (BR47).
   Chỉ tính SoTienGiam đã chốt; không tính đang giữ hoặc đã hủy.
   NULL ngân sách = không giới hạn; ngân sách 0 cũng là hết ngân sách.
   Hai truy vấn con lồng nhau trong WHERE:
   tầng ngoài SUM, tầng trong chọn các khoản giảm đã chốt. */
SELECT km.MaKM,km.TenKM,km.NganSachToiDa
FROM dbo.KHUYEN_MAI km
WHERE km.NganSachToiDa IS NOT NULL
  AND km.NganSachToiDa <=
  (
      SELECT COALESCE(SUM(x.SoTienGiam),0)
      FROM
      (
          SELECT a.MaKM,a.SoTienGiam
          FROM dbo.AP_DUNG_KM a
          WHERE a.TrangThaiApDung='DaChot'
      ) AS x
      WHERE x.MaKM=km.MaKM
  )
ORDER BY km.MaKM;
GO
