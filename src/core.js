// Build 1: analyze(csv) - đọc CSV, kiểm tra, cảnh báo, tổng hợp (đề mục 5, 10).
(function () {
  'use strict';

  const COLUMNS = ['date', 'owner', 'task', 'minutes', 'status', 'project'];
  const OVERLOAD_LIMIT = 480;

  // Bảng ánh xạ status. Khóa: ô status đã trim, gộp khoảng trắng, chữ thường.
  // Muốn nhận thêm cách viết mới thì thêm một dòng. Không có trong bảng -> ERROR.
  // Dùng Map để chữ lạ như "constructor" không bị nhận nhầm.
  const STATUS_MAP = new Map([
    // Bốn status của đề (mục 4)
    ['todo', 'Todo'],
    ['in progress', 'In Progress'],
    ['done', 'Done'],
    ['blocked', 'Blocked'],
    // Cải tiến so với đề (quy tắc 3, 5)
    ['doing', 'Todo'],
    ['inprogress', 'In Progress'],
  ]);

  const clean = (s) => String(s).trim().replace(/\s+/g, ' ');
  const key = (s) => clean(s).toLowerCase();
  const sum = (records) => records.reduce((total, r) => total + r.minutes, 0);

  function groupBy(records, keyOf) {
    const groups = new Map();
    for (const r of records) {
      const k = JSON.stringify(keyOf(r));
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    return [...groups.values()]; // theo thứ tự xuất hiện đầu tiên
  }

  // CSV text -> mảng dòng (mỗi dòng là mảng ô). Trả null nếu ngoặc kép không đóng.
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    let fieldStart = true;
    let hasQuote = false;
    const endField = () => { row.push(field); field = ''; fieldStart = true; };
    const endRow = () => {
      endField();
      const blank = row.length === 1 && !hasQuote && row[0].trim() === '';
      if (!blank) rows.push(row);
      row = [];
      hasQuote = false;
    };

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c !== '"') field += c;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else if (c === '"' && fieldStart) {
        inQuotes = true;
        hasQuote = true;
        fieldStart = false;
      } else if (c === ',') {
        endField();
      } else if (c === '\n' || (c === '\r' && text[i + 1] === '\n')) {
        if (c === '\r') i++;
        endRow();
      } else {
        field += c;
        fieldStart = false;
      }
    }
    if (inQuotes) return null;
    endRow();
    return rows;
  }

  // Header đúng 6 cột, mọi thứ tự -> { index } hoặc { error }.
  function mapHeader(header) {
    const names = header.map((h) => h.trim().toLowerCase());
    const missing = COLUMNS.filter((c) => !names.includes(c));
    if (names.length === COLUMNS.length && missing.length === 0) {
      return { index: Object.fromEntries(names.map((n, i) => [n, i])) };
    }
    const extra = names.filter((n, i) => !COLUMNS.includes(n) || names.indexOf(n) !== i);
    const parts = [];
    if (missing.length) parts.push(`thiếu cột: ${missing.join(', ')}`);
    if (extra.length) parts.push(`thừa hoặc trùng cột: ${extra.join(', ')}`);
    return { error: `Header sai (${parts.join('; ')})` };
  }

  // Ngày: năm 4 chữ số, tháng và ngày 1 hoặc 2 chữ số (cải tiến so với đề mục 4).
  // Trả về dạng YYYY-MM-DD để '2026-2-3' và '2026-02-03' là cùng một ngày, hoặc null.
  function parseDate(text) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    if (!m) return null;
    const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month < 1 || month > 12 || day < 1 || day > days[month - 1]) return null;
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  function validateRecord(cells, index, no) {
    const cell = (name) => cells[index[name]] ?? '';
    const date = parseDate(cell('date').trim());
    const owner = clean(cell('owner'));
    const task = clean(cell('task'));
    const project = clean(cell('project'));
    const status = STATUS_MAP.get(key(cell('status')));
    const minutesText = cell('minutes').trim();
    const minutesOk = /^\d+$/.test(minutesText);

    const reasons = [];
    if (cells.length < COLUMNS.length) reasons.push(`Thiếu ô: chỉ có ${cells.length} ô`);
    if (date === null) reasons.push('Ngày không hợp lệ');
    if (!owner) reasons.push('Thiếu người làm (owner)');
    if (!task) reasons.push('Thiếu tên việc (task)');
    if (!project) reasons.push('Thiếu dự án (project)');
    if (!minutesOk) reasons.push('Số phút phải là số nguyên từ 0 trở lên');
    if (status === undefined) reasons.push('Status ngoài danh sách');
    const extraCells = Math.max(0, cells.length - COLUMNS.length);
    if (extraCells && reasons.length) reasons.push(`Thừa ${extraCells} ô`);

    return {
      no,
      date: date ?? cell('date').trim(),
      owner,
      task,
      minutes: minutesOk ? Number(minutesText) : cell('minutes'),
      status: status ?? clean(cell('status')),
      project,
      result: reasons.length ? 'ERROR' : 'VALID',
      reasons,
      extraCells,
    };
  }

  // Đánh dấu WARNING vào các bản ghi hợp lệ, trả về danh sách cảnh báo.
  function findWarnings(valid) {
    const warnings = [];
    const add = (type, records, reason) => {
      warnings.push({ type, records: records.map((r) => r.no) });
      for (const r of records) {
        r.result = 'WARNING';
        r.reasons.push(reason);
      }
    };
    const sameWork = (r) => [r.date, key(r.owner), key(r.task), key(r.project)];

    for (const g of groupBy(valid, (r) => [...sameWork(r), r.minutes, r.status])) {
      if (g.length > 1) add('DUPLICATE', g.slice(1), `Trùng với bản ghi ${g[0].no}`);
    }
    for (const g of groupBy(valid, sameWork)) {
      if (new Set(g.map((r) => r.minutes)).size > 1) {
        add('CONFLICT', g, 'Cùng ngày, người, việc, dự án nhưng khác số phút');
      }
    }
    for (const g of groupBy(valid, (r) => [r.date, key(r.owner)])) {
      if (sum(g) > OVERLOAD_LIMIT) {
        add('OVERLOAD', g, `Quá tải: ${sum(g)} phút trong ngày ${g[0].date}`);
      }
    }
    // Cải tiến so với đề: dòng thừa ô nhưng 6 ô đều đúng thì vẫn tính, chờ người duyệt.
    for (const r of valid.filter((x) => x.extraCells)) {
      add('EXTRA_FIELDS', [r], `Thừa ${r.extraCells} ô, phần thừa bị bỏ qua`);
    }
    return warnings;
  }

  // Tổng theo người hoặc dự án; nhãn là cách viết ở bản ghi hợp lệ đầu tiên.
  function summarize(valid, field, duplicates) {
    return groupBy(valid, (r) => key(r[field])).map((g) => ({
      label: g[0][field],
      count: g.length,
      minutes: sum(g),
      minutesNoDup: sum(g.filter((r) => !duplicates.has(r.no))),
    }));
  }

  function failure(reason) {
    return {
      ok: false,
      structureError: reason,
      summary: { minutes: 0, minutesNoDup: 0, valid: 0, errors: 0, warnings: 0 },
      owners: [],
      projects: [],
      warnings: [],
      records: [],
    };
  }

  function analyze(csv) {
    const rows = parseCsv(String(csv ?? '').replace(/^\uFEFF/, ''));
    if (rows === null) return failure('Có ngoặc kép mở mà không đóng');
    if (rows.length === 0) return failure('File trống, không có dòng header');
    const { index, error } = mapHeader(rows[0]);
    if (error) return failure(error);

    const records = rows.slice(1).map((cells, i) => validateRecord(cells, index, i + 1));
    const valid = records.filter((r) => r.result !== 'ERROR');
    const warnings = findWarnings(valid);
    const duplicates = new Set(
      warnings.filter((w) => w.type === 'DUPLICATE').flatMap((w) => w.records),
    );

    return {
      ok: true,
      structureError: null,
      summary: {
        minutes: sum(valid),
        minutesNoDup: sum(valid.filter((r) => !duplicates.has(r.no))),
        valid: valid.length,
        errors: records.length - valid.length,
        warnings: warnings.length,
      },
      owners: summarize(valid, 'owner', duplicates),
      projects: summarize(valid, 'project', duplicates),
      warnings,
      records,
    };
  }

  // Chỉ xuất analyze: require(...) và { analyze } đều dùng được; mở bằng <script> thì là biến toàn cục.
  analyze.analyze = analyze;
  if (typeof module !== 'undefined' && module.exports) module.exports = analyze;
  else globalThis.analyze = analyze;
})();
