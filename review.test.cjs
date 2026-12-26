'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const analyze = require('./src/core.js');
const { createReview } = require('./src/review.js');

// ============ KẾT QUẢ MONG ĐỢI: suy ra từ mục 5 và mục 12, không chạy code để lấy số ============
// Mọi test dùng dữ liệu mẫu (biến MAU bên dưới).
const MONG_DOI = {
  r01: { daDuyet: 720, biLoai: 0 },
  r02: { daDuyet: 690, biLoai: 30, alice: 555, alpha: 600 }, // 720 - 30, 585 - 30, 630 - 30
  r03: { daDuyet: 720, biLoai: 0 },
  r04: [false, false, false, true], // bản 1 VALID, bản 8 ERROR, bản 99 không có, bản 12 WARNING
  r05: [false, false, true], // lý do '', '   ', 'Nhập trùng'
  r06: { daDuyet: 180, alice: 45, alpha: 90 }, // bớt 510 + 30 = 540
  r07: [[6, 510, 'Sai số phút'], [12, 30, 'Nhập trùng']],
  r08: { tongGoc: 720, soCanhBao: 2 },
  r09: { daDuyet: 720, soQuyetDinh: 0 },
};
// ==========================================================================================

// Dữ liệu mẫu ở mục 4 của đề, ghi thẳng vào đây để test không phụ thuộc file bên ngoài.
const MAU = `date,owner,task,minutes,status,project
2026-12-01,Alice,Prepare report,30,Done,Alpha
2026-12-01,Bob,"Call, supplier",45,In Progress,Alpha
2026-12-01," Alice ",Review report,15,Done,Alpha
2026-12-01,Carol,Fix dashboard,0,Blocked,Beta
2026-12-02,Bob,Update spec,60,Done,Beta
2026-12-02,Alice,Deploy patch,510,In Progress,Alpha
2026-12-02,Carol,Fix dashboard,30,Blocked,Beta
2026-02-30,Alice,Correct date,20,Done,Alpha
2026-12-02,,Missing owner,20,Done,Alpha
2026-12-02,Bob,Negative minutes,-5,Done,Beta
2026-12-02,Bob,Decimal minutes,15.5,Done,Beta
2026-12-01,Alice,Prepare report,30,Done,Alpha
`;
const phut = (ds, label) => ds.find((g) => g.label === label).minutes;
const duoc = (viec) => { try { viec(); return true; } catch { return false; } };

function ca(ma, ten, thucTe) {
  const skip = MONG_DOI[ma] === undefined && `chưa điền MONG_DOI.${ma}`;
  test(`${ma} ${ten}`, { skip }, () => {
    const result = analyze(MAU);
    assert.deepStrictEqual(thucTe(createReview(result), result), MONG_DOI[ma]);
  });
}

ca('r01', 'chưa quyết định gì thì giữ hết', (rv) => {
  const t = rv.totals();
  return { daDuyet: t.minutes, biLoai: t.excludedMinutes };
});

ca('r02', 'loại bản 12: tổng chung, người, dự án cùng giảm', (rv) => {
  rv.exclude(12, 'Nhập trùng');
  const t = rv.totals();
  return { daDuyet: t.minutes, biLoai: t.excludedMinutes,
    alice: phut(t.owners, 'Alice'), alpha: phut(t.projects, 'Alpha') };
});

ca('r03', 'loại bản 12 rồi hoàn tác', (rv) => {
  rv.exclude(12, 'Nhập trùng');
  rv.restore(12);
  const t = rv.totals();
  return { daDuyet: t.minutes, biLoai: t.excludedMinutes };
});

ca('r04', 'chỉ loại được bản ghi WARNING', (rv) =>
  [1, 8, 99, 12].map((no) => duoc(() => rv.exclude(no, 'Thử'))));

ca('r05', 'bắt buộc có lý do', (rv) =>
  ['', '   ', 'Nhập trùng'].map((lyDo) => duoc(() => rv.exclude(12, lyDo))));

ca('r06', 'loại bản 6 và 12: bản ERROR vẫn không được tính', (rv) => {
  rv.exclude(6, 'Sai số phút');
  rv.exclude(12, 'Nhập trùng');
  const t = rv.totals();
  return { daDuyet: t.minutes, alice: phut(t.owners, 'Alice'), alpha: phut(t.projects, 'Alpha') };
});

ca('r07', 'nhật ký xếp theo số bản ghi', (rv) => {
  rv.exclude(12, ' Nhập trùng ');
  rv.exclude(6, 'Sai số phút');
  return rv.log().map((d) => [d.no, d.minutes, d.reason]);
});

ca('r08', 'tổng gốc và cảnh báo không đổi sau khi loại bản 6 và 12', (rv, result) => {
  rv.exclude(6, 'Sai số phút');
  rv.exclude(12, 'Nhập trùng');
  rv.totals();
  return { tongGoc: result.summary.minutes, soCanhBao: result.warnings.length };
});

ca('r09', 'phân tích lại thì mọi quyết định cũ bị xóa', (rv) => {
  rv.exclude(12, 'Nhập trùng');
  const moi = createReview(analyze(MAU));
  return { daDuyet: moi.totals().minutes, soQuyetDinh: moi.log().length };
});
