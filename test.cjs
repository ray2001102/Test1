'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./src/core.js');
const analyze = core.analyze || core;

// ============ KẾT QUẢ MONG ĐỢI: suy ra từ mục 5, không chạy code để lấy số ============
// tong    = [minutes, minutesNoDup, valid, errors, warnings]
// ketQua  = mỗi bản ghi một chữ theo thứ tự: V (VALID), W (WARNING), E (ERROR). Ví dụ 'VWE'
// canhBao = [[loại, [số thứ tự]]], xếp theo loại CONFLICT, DUPLICATE, OVERLOAD rồi số thứ tự.
//           Riêng DUPLICATE chỉ ghi các bản bị đánh dấu (không ghi bản đầu).
// nguoi, duAn = [[label, count, minutes, minutesNoDup]], xếp theo label (chữ hoa trước)
// loi     = [ok, cóLýDoLỗi, tong, sốRecords, sốOwners, sốProjects, sốWarnings]
const MONG_DOI = {
  t01: { tong: [720, 690, 8, 4, 2], ketQua: 'VVVVVWVEEEEW',
    canhBao: [['DUPLICATE', [12]], ['OVERLOAD', [6]]],
    nguoi: [['Alice', 4, 585, 555], ['Bob', 2, 105, 105], ['Carol', 2, 30, 30]],
    duAn: [['Alpha', 5, 630, 600], ['Beta', 3, 90, 90]] },
  t02: { tong: [15, 15, 2, 0, 0], ketQua: 'VV', task1: 'Họp, "khẩn" lần 2' },
  t03: { tong: [30, 30, 2, 1, 0], so: [[1, 'V'], [2, 'E'], [3, 'V']], duAn: [['X', 2, 30, 30]] },
  t04: [false, true, [0, 0, 0, 0, 0], 0, 0, 0, 0],
  t05: { tong: [10, 10, 1, 0, 0], banGhi: [['2026-03-05', 'An', 'A', 10, 'Done', 'X']],
    nguoi: [['An', 1, 10, 10]], duAn: [['X', 1, 10, 10]] },
  t06: Array(4).fill([false, true, [0, 0, 0, 0, 0], 0, 0, 0, 0]), // thiếu, thừa, trùng 7 cột, trùng 6 cột
  t07: { tong: [40, 40, 4, 4, 0], ketQua: 'EVEVEEVV' },
  t08: { tong: [30, 30, 2, 6, 0], ketQua: 'VVEEEEEE' },
  t09: { tong: [60, 60, 6, 1, 0], ketQua: 'VVVVVVE' },
  t10: { tong: [20, 20, 2, 5, 1], ketQua: 'EEEEWEV', // dòng 5 thừa ô: cảnh báo (cải tiến)
    coLyDo: [true, true, true, true, true, true, false] },
  t11: { tong: [30, 30, 2, 1, 0], ketQua: 'EVV',
    nguoi: [['An Nguyen', 2, 30, 30]], duAn: [['Du An', 2, 30, 30]] },
  t12: { tong: [30, 10, 3, 0, 1], ketQua: 'VWW',
    canhBao: [['DUPLICATE', [2, 3]]], nguoi: [['An', 3, 30, 10]] },
  t13: { tong: [20, 20, 2, 0, 0], ketQua: 'VV', canhBao: [] },
  t14: { tong: [1061, 1061, 5, 1, 1], ketQua: 'VVEVWW', canhBao: [['OVERLOAD', [5, 6]]] },
  t15: { tong: [160, 160, 6, 0, 1], ketQua: 'WWWVVV', canhBao: [['CONFLICT', [1, 2, 3]]] },
  t16: { tong: [700, 400, 3, 0, 3], ketQua: 'WWW',
    canhBaoKhacTrung: [['CONFLICT', [1, 2, 3]], ['OVERLOAD', [1, 2, 3]]],
    soNhomTrung: 1, coLyDo: [true, true, true] },
  t17: { tong: [520, 265, 5, 0, 3],
    canhBao: [['DUPLICATE', [2]], ['DUPLICATE', [5]], ['OVERLOAD', [1, 2, 3]]],
    nguoi: [['An', 3, 510, 260], ['Binh', 2, 10, 5]],
    duAn: [['X', 4, 510, 255], ['Y', 1, 10, 10]] },
};
// =================================================================================

const H = 'date,owner,task,minutes,status,project';
const csv = (...dong) => [H, ...dong].join('\n') + '\n';

const theoChuoi = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const tong = (r) => [r.summary.minutes, r.summary.minutesNoDup, r.summary.valid,
  r.summary.errors, r.summary.warnings];
const ketQua = (r) => r.records.map((x) => x.result[0]).join('');
const coLyDo = (r) => r.records.map((x) => x.reasons.length > 0);
// Đề không nói DUPLICATE có ghi bản đầu hay không: bỏ bản VALID để test không phụ thuộc cách chọn.
const canhBao = (r) => r.warnings
  .map((w) => [w.type, w.records
    .filter((no) => w.type !== 'DUPLICATE' || r.records[no - 1].result !== 'VALID')
    .sort((a, b) => a - b)])
  .sort((a, b) => theoChuoi(a[0], b[0]) || a[1][0] - b[1][0]);
const nhom = (ds) => ds
  .map((g) => [g.label, g.count, g.minutes, g.minutesNoDup])
  .sort((a, b) => theoChuoi(a[0], b[0]));
const loi = (r) => [r.ok, typeof r.structureError === 'string' && r.structureError !== '',
  tong(r), r.records.length, r.owners.length, r.projects.length, r.warnings.length];

function ca(ma, ten, thucTe) {
  const skip = MONG_DOI[ma] === undefined && `chưa điền MONG_DOI.${ma}`;
  test(`${ma} ${ten}`, { skip }, () => {
    assert.deepStrictEqual(thucTe(), MONG_DOI[ma]);
  });
}

ca('t01', 'dữ liệu mẫu mục 4', () => {
  const r = analyze(csv(
    '2026-12-01,Alice,Prepare report,30,Done,Alpha',
    '2026-12-01,Bob,"Call, supplier",45,In Progress,Alpha',
    '2026-12-01," Alice ",Review report,15,Done,Alpha',
    '2026-12-01,Carol,Fix dashboard,0,Blocked,Beta',
    '2026-12-02,Bob,Update spec,60,Done,Beta',
    '2026-12-02,Alice,Deploy patch,510,In Progress,Alpha',
    '2026-12-02,Carol,Fix dashboard,30,Blocked,Beta',
    '2026-02-30,Alice,Correct date,20,Done,Alpha',
    '2026-12-02,,Missing owner,20,Done,Alpha',
    '2026-12-02,Bob,Negative minutes,-5,Done,Beta',
    '2026-12-02,Bob,Decimal minutes,15.5,Done,Beta',
    '2026-12-01,Alice,Prepare report,30,Done,Alpha',
  ));
  return { tong: tong(r), ketQua: ketQua(r), canhBao: canhBao(r),
    nguoi: nhom(r.owners), duAn: nhom(r.projects) };
});

ca('t02', 'dấu phẩy, "" và xuống dòng trong ngoặc kép', () => {
  const r = analyze(csv(
    '2026-03-05,An,"Họp, ""khẩn""\nlần 2",10,Done,X',
    '2026-03-05,An,Ghi chú,5,Done,X',
  ));
  return { tong: tong(r), ketQua: ketQua(r), task1: r.records[0].task.replace(/\s+/g, ' ') };
});

ca('t03', 'CRLF và dòng trống không tính số thứ tự', () => {
  const r = analyze(`${H}\r\n\r\n2026-03-05,An,A,10,Done,"X"\r\n\r\n2026-03-05,An,B,-1,Done,X\r\n2026-03-05,An,C,20,Done,X\r\n`);
  return { tong: tong(r), so: r.records.map((x) => [x.no, x.result[0]]), duAn: nhom(r.projects) };
});

ca('t04', 'ngoặc kép không đóng', () =>
  loi(analyze(csv('2026-03-05,An,A,10,Done,X', '2026-03-05,An,"B,10,Done,X'))));

ca('t05', 'header đảo thứ tự, viết hoa, có khoảng trắng', () => {
  const r = analyze(' Project , STATUS,Minutes ,task,Owner,DATE\nX,Done,10,A,An,2026-03-05\n');
  return { tong: tong(r),
    banGhi: r.records.map((x) => [x.date, x.owner, x.task, x.minutes, x.status, x.project]),
    nguoi: nhom(r.owners), duAn: nhom(r.projects) };
});

ca('t06', 'header thiếu, thừa, trùng cột', () => [
  'date,owner,task,minutes,status\n2026-03-05,An,A,10,Done\n',
  `${H},note\n2026-03-05,An,A,10,Done,X,n\n`,
  `${H},status\n2026-03-05,An,A,10,Done,X,OK\n`,
  'date,owner,task,minutes,status,status\n2026-03-05,An,A,10,Done,Done\n',
].map((s) => loi(analyze(s))));

// Cải tiến so với đề mục 4: nhận tháng, ngày viết 1 chữ số ('2026-2-3' = '2026-02-03').
ca('t07', 'ngày có thật và không có thật', () => {
  const ngay = ['2026-02-29', '2028-02-29', '2100-02-29', '2000-02-29', '2026-13-01',
    '2026-04-31', '2026-2-3', '2026-12-31'];
  const r = analyze(csv(...ngay.map((d, i) => `${d},An,T${i},10,Done,X`)));
  return { tong: tong(r), ketQua: ketQua(r) };
});

ca('t08', 'định dạng minutes', () => {
  const phut = ['0', ' 30 ', '-5', '15.5', '30.0', '+30', '1e2', ''];
  const r = analyze(csv(...phut.map((p, i) => `2026-03-05,An,T${i},${p},Done,X`)));
  return { tong: tong(r), ketQua: ketQua(r) };
});

// Bảng ánh xạ status (bỏ qua hoa/thường và dấu cách thừa).
// Cải tiến so với đề mục 5: nhận thêm 'Doing' là Todo, 'InProgress' là In Progress.
//   ô ghi                | status chuẩn | kết quả
//   '  in   progress '   | In Progress  | V
//   'Doing'              | Todo         | V  (cải tiến)
//   'TODO'               | Todo         | V
//   'blocked'            | Blocked      | V
//   'dOnE'               | Done         | V
//   'InProgress'         | In Progress  | V  (cải tiến)
//   ''                   | (không có)   | E
ca('t09', 'status chuẩn hóa và status lạ', () => {
  const st = ['  in   progress ', 'Doing', 'TODO', 'blocked', 'dOnE', 'InProgress', ''];
  const r = analyze(csv(...st.map((s, i) => `2026-03-05,An,T${i},10,${s},X`)));
  return { tong: tong(r), ketQua: ketQua(r) };
});

ca('t10', 'trường rỗng và sai số trường', () => {
  const r = analyze(csv(
    '2026-03-05,   ,A,10,Done,X',
    '2026-03-05,An,  ,10,Done,X',
    '2026-03-05,An,A,10,Done,  ',
    '2026-03-05,An,A,10,Done',
    '2026-03-05,An,A,10,Done,X,thừa',
    ',,,,,',
    '2026-03-05,An,B,10,Done,X',
  ));
  return { tong: tong(r), ketQua: ketQua(r), coLyDo: coLyDo(r) };
});

ca('t11', 'gộp nhóm owner, project; nhãn từ bản hợp lệ đầu tiên', () => {
  const r = analyze(csv(
    '2026-03-05,AN NGUYEN,A,-1,Done,DU AN',
    '2026-03-05,  An   Nguyen ,B,10,Done, Du  An ',
    '2026-03-05,an nguyen,C,20,Done,du an',
  ));
  return { tong: tong(r), ketQua: ketQua(r), nguoi: nhom(r.owners), duAn: nhom(r.projects) };
});

ca('t12', 'ba dòng trùng khác hoa thường, khoảng trắng', () => {
  const r = analyze(csv(
    '2026-03-05,An,Viet bao cao,10,Done,X',
    '2026-03-05,an,VIET  BAO  CAO,10,done,x',
    '2026-03-05, An ,viet bao cao,10,DONE,X',
  ));
  return { tong: tong(r), ketQua: ketQua(r), canhBao: canhBao(r), nguoi: nhom(r.owners) };
});

ca('t13', 'khác status thì không trùng', () => {
  const r = analyze(csv('2026-03-05,An,A,10,Done,X', '2026-03-05,An,A,10,Todo,X'));
  return { tong: tong(r), ketQua: ketQua(r), canhBao: canhBao(r) };
});

ca('t14', 'quá tải: ranh giới 480, dòng ERROR, khác ngày', () => {
  const r = analyze(csv(
    '2026-03-05,An,A,300,Done,X',
    '2026-03-05,An,B,180,Done,X',
    '2026-03-05,An,C,100,Unknown,X',
    '2026-03-06,An,D,100,Done,X',
    '2026-03-05,Binh,A,300,Done,X',
    '2026-03-05, binh ,B,181,Done,Y',
  ));
  return { tong: tong(r), ketQua: ketQua(r), canhBao: canhBao(r) };
});

ca('t15', 'xung đột minutes, không xét status', () => {
  const r = analyze(csv(
    '2026-03-05,An,A,10,Done,X',
    '2026-03-05,an,a,20,Todo,x',
    '2026-03-05,An,A,10,Blocked,X',
    '2026-03-05,An,A,30,Done,Y',
    '2026-03-06,An,A,40,Done,X',
    '2026-03-05,Binh,A,50,Done,X',
  ));
  return { tong: tong(r), ketQua: ketQua(r), canhBao: canhBao(r) };
});

ca('t16', 'một bản ghi vừa trùng, xung đột, quá tải', () => {
  const r = analyze(csv(
    '2026-03-05,An,A,300,Done,X',
    '2026-03-05,An,A,300,Done,X',
    '2026-03-05,An,A,100,Done,X',
  ));
  return { tong: tong(r), ketQua: ketQua(r),
    canhBaoKhacTrung: canhBao(r).filter((w) => w[0] !== 'DUPLICATE'),
    soNhomTrung: r.warnings.filter((w) => w.type === 'DUPLICATE').length,
    coLyDo: coLyDo(r) };
});

ca('t17', 'minutesNoDup theo người, dự án; quá tải xét tổng gốc', () => {
  const r = analyze(csv(
    '2026-03-05,An,A,250,Done,X',
    '2026-03-05,An,A,250,Done,X',
    '2026-03-05,An,B,10,Done,Y',
    '2026-03-05,Binh,C,5,Done,X',
    '2026-03-05,Binh,C,5,Done,X',
  ));
  return { tong: tong(r), canhBao: canhBao(r), nguoi: nhom(r.owners), duAn: nhom(r.projects) };
});
