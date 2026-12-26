// Build 3: duyệt cảnh báo - giữ hoặc loại bản ghi WARNING, tính tổng đã duyệt (đề mục 12).
// Không sửa kết quả của analyze: tổng gốc và danh sách cảnh báo luôn giữ nguyên.
(function () {
  'use strict';

  const groupKey = (s) => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
  const sum = (records) => records.reduce((total, r) => total + r.minutes, 0);

  // Mỗi lần phân tích dữ liệu mới thì tạo một phiên duyệt mới, nên quyết định cũ tự mất.
  function createReview(result) {
    const decisions = new Map(); // số bản ghi -> lý do loại
    const byNo = new Map(result.records.map((r) => [r.no, r]));
    const counted = result.records.filter((r) => r.result !== 'ERROR');
    const isExcluded = (no) => decisions.has(no);

    function exclude(no, reason) {
      const record = byNo.get(no);
      if (!record || record.result !== 'WARNING') {
        throw new Error('Chỉ loại được bản ghi WARNING.');
      }
      const text = String(reason ?? '').trim();
      if (!text) throw new Error('Cần nhập lý do trước khi loại.');
      decisions.set(no, text);
    }

    // Gom một lượt theo nhãn để file nhiều người vẫn nhanh.
    function approvedGroups(groups, field) {
      const kept = new Map(groups.map((g) => [groupKey(g.label), { label: g.label, count: 0, minutes: 0 }]));
      for (const r of counted) {
        if (isExcluded(r.no)) continue;
        const group = kept.get(groupKey(r[field]));
        group.count += 1;
        group.minutes += r.minutes;
      }
      return [...kept.values()];
    }

    function totals() {
      return {
        minutes: sum(counted.filter((r) => !isExcluded(r.no))),
        excludedMinutes: sum(counted.filter((r) => isExcluded(r.no))),
        excludedCount: decisions.size,
        owners: approvedGroups(result.owners, 'owner'),
        projects: approvedGroups(result.projects, 'project'),
      };
    }

    // Nhật ký quyết định, xếp theo số bản ghi.
    function log() {
      return [...decisions]
        .sort((a, b) => a[0] - b[0])
        .map(([no, reason]) => {
          const { date, owner, task, project, minutes } = byNo.get(no);
          return { no, date, owner, task, project, minutes, reason };
        });
    }

    return {
      exclude,
      restore: (no) => decisions.delete(no),
      isExcluded,
      reasonOf: (no) => decisions.get(no),
      totals,
      log,
    };
  }

  // Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức: thêm dấu ' phía trước, trừ khi là số.
  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  const toCsv = (rows) => rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';

  const api = { createReview, toCsv, groupKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.WorkPulseReview = api;
})();
