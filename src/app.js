// Build 2 và 3: giao diện. Mọi nội dung CSV đưa vào trang bằng textContent, không dùng innerHTML.
(function () {
  'use strict';

  const { createReview, toCsv, groupKey } = globalThis.WorkPulseReview;
  const analyze = globalThis.analyze;

  const SAMPLE = `date,owner,task,minutes,status,project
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
  const LIMIT = 480; // phút một người một ngày, chỉ để vẽ vạch; cảnh báo do analyze quyết định
  const QUICK_REASONS = ['Nhập trùng', 'Sai số phút', 'Nhập nhầm ngày'];
  const WARNING_NAMES = {
    DUPLICATE: 'Trùng', CONFLICT: 'Xung đột', OVERLOAD: 'Quá tải', EXTRA_FIELDS: 'Thừa ô',
  };
  const MEASURES = { minutes: 'Tổng gốc', noDup: 'Bỏ bản trùng', approved: 'Đã duyệt' };
  const FILTERS = { all: 'Tất cả', WARNING: 'WARNING', ERROR: 'ERROR', excluded: 'Đã loại' };
  const PAGE = 300; // số dòng mỗi lần hiện trong bảng
  const PEOPLE_PAGE = 12;
  const WARNING_PAGE = 20;
  const CARD_LINES = 6;
  const SLIP_LINES = 200;

  const $ = (id) => document.getElementById(id);
  const num = (n) => n.toLocaleString('vi-VN');
  const sum = (records) => records.reduce((total, r) => total + r.minutes, 0);
  const hours = (m) => (m < 60 ? `${m} phút` : `${num(Math.floor(m / 60))} giờ ${m % 60} phút`);
  const shortDate = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const refs = (list) => list.map((no) => `#${no}`).join(', ');

  const blank = () => ({
    result: null, review: null, duplicates: new Set(), slip: null, filter: 'all',
    limit: PAGE, people: PEOPLE_PAGE, warnings: WARNING_PAGE,
    editing: null, draft: '', formError: '', struck: null, fresh: false,
  });
  const state = { source: '', opener: null, ...blank() };

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node[k] = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  const announce = (text) => { $('live').textContent = text; };
  const recordOf = (no) => state.result.records[no - 1];
  const byFocusKey = (k) => [...document.querySelectorAll('[data-f]')].find((n) => n.dataset.f === k);

  // ---------- Truy vết: từ một con số ra đúng các bản ghi tạo nên nó ----------

  const counted = () => state.result.records.filter((r) => r.result !== 'ERROR');
  const isOut = {
    minutes: () => false,
    noDup: (r) => state.duplicates.has(r.no),
    approved: (r) => state.review.isExcluded(r.no),
  };

  // Con số đang hiện trên trang, lấy từ analyze/review để đối chiếu với phép cộng trong phiếu.
  function reported(trace) {
    const { result, review } = state;
    const approved = review.totals();
    if (trace.type === 'total') {
      return { minutes: result.summary.minutes, noDup: result.summary.minutesNoDup,
        approved: approved.minutes }[trace.measure];
    }
    const field = trace.type === 'owner' ? 'owners' : 'projects';
    if (trace.measure === 'approved') return approved[field][trace.i].minutes;
    const group = result[field][trace.i];
    return trace.measure === 'noDup' ? group.minutesNoDup : group.minutes;
  }

  // Bản đầu của nhóm trùng không bị đánh dấu, nhưng cần hiện để so sánh.
  function duplicateOrigin(no) {
    const id = (r) => JSON.stringify(
      [r.date, groupKey(r.owner), groupKey(r.task), r.minutes, r.status, groupKey(r.project)]);
    const target = id(recordOf(no));
    return state.result.records.find((r) => r.result !== 'ERROR' && id(r) === target);
  }

  function explainWarning(w) {
    const records = w.records.map(recordOf);
    const first = records[0];
    switch (w.type) {
      case 'DUPLICATE': {
        const origin = duplicateOrigin(first.no);
        return { title: `${first.owner} nhập trùng "${first.task}"`, origin, records: [origin, ...records],
          note: `${refs(w.records)} giống ${refs([origin.no])} ở cả sáu trường. Loại bản trùng thì bớt ${num(sum(records))} phút.` };
      }
      case 'OVERLOAD':
        return { title: `${first.owner} làm ${num(sum(records))} phút ngày ${shortDate(first.date)}`, records,
          total: sum(records), note: `Vượt mức ${LIMIT} phút một ngày: thừa ${num(sum(records) - LIMIT)} phút.` };
      case 'CONFLICT': {
        const values = [...new Set(records.map((r) => r.minutes))].map(num).join(' và ');
        return { title: `${first.owner} ghi "${first.task}" hai kiểu`, records,
          note: `Cùng ngày, người, việc, dự án nhưng số phút khác nhau: ${values}.` };
      }
      default:
        return { title: `Dòng ${refs(w.records)} có nhiều hơn sáu ô`, records,
          note: 'Phần thừa không được dùng.' };
    }
  }

  function slipOf(trace) {
    if (trace.type === 'warning') return explainWarning(state.result.warnings[trace.i]);
    if (trace.type === 'excluded') {
      const records = counted().filter(isOut.approved);
      return { title: 'Phút đã loại', records, total: sum(records),
        note: records.length ? 'Đã trừ khỏi tổng đã duyệt. Tổng gốc không đổi.' : 'Chưa loại bản ghi nào.' };
    }
    let mine = counted();
    let title = 'Cả nhóm';
    if (trace.type === 'owner' || trace.type === 'project') {
      title = state.result[trace.type === 'owner' ? 'owners' : 'projects'][trace.i].label;
      mine = mine.filter((r) => groupKey(r[trace.type]) === groupKey(title));
    } else if (trace.type === 'day') {
      const { label } = state.result.owners[trace.i];
      const records = mine.filter((r) => r.date === trace.date && groupKey(r.owner) === groupKey(label));
      const total = sum(records);
      return { title: `${label}, ngày ${shortDate(trace.date)}`, records, total,
        note: total > LIMIT ? `Vượt mức ${LIMIT} phút một ngày: thừa ${num(total - LIMIT)} phút.` : '' };
    }
    const out = mine.filter(isOut[trace.measure]);
    return { title, measured: true, records: mine.filter((r) => !isOut[trace.measure](r)), total: reported(trace),
      check: true,
      note: out.length ? `Không cộng ${num(sum(out))} phút của ${out.length > 8 ? `${num(out.length)} bản ghi` : refs(out.map((r) => r.no))} vì ${trace.measure === 'noDup' ? 'là bản trùng' : 'đã bị loại'}.` : '' };
  }

  function openSlip(trace, opener) {
    if (opener) state.opener = opener;
    state.slip = trace;
    state.editing = null;
    render();
    $('slip').scrollTop = 0;
    $('slip-title').focus({ preventScroll: true });
  }

  function closeSlip() {
    state.slip = null;
    state.editing = null;
    render();
    const back = state.opener && byFocusKey(state.opener);
    if (back) back.focus({ preventScroll: true });
  }

  function traceButton(trace, cls, label, ...children) {
    const f = JSON.stringify(trace);
    return el('button', { type: 'button', class: `trace ${cls}`, 'data-f': f, 'aria-label': label,
      'aria-pressed': String(f === JSON.stringify(state.slip)), onclick: () => openSlip(trace, f) }, ...children);
  }

  // ---------- Quyết định giữ hay loại, dùng chung cho thẻ cảnh báo, phiếu và bảng ----------

  function decision(r, place) {
    const { review } = state;
    if (r.result !== 'WARNING') return null;
    const id = `${place}:${r.no}`;
    if (review.isExcluded(r.no)) {
      return el('div', { class: 'decision' },
        el('span', { class: 'out-reason' }, 'Đã loại: ', review.reasonOf(r.no)),
        el('button', { type: 'button', class: 'btn small', 'data-f': `act${id}`,
          'aria-label': `Hoàn tác, giữ lại bản ghi ${r.no}`, onclick: () => restore(r.no, id) }, 'Hoàn tác'));
    }
    if (state.editing !== id) {
      return el('div', { class: 'decision' }, el('span', { class: 'kept' }, 'Đang giữ'),
        el('button', { type: 'button', class: 'btn small cut', 'data-f': `act${id}`,
          'aria-label': `Loại bản ghi ${r.no}`, onclick: () => startEdit(id) }, 'Loại'));
    }
    const input = el('input', { type: 'text', id: 'reason', 'data-f': 'reason', autocomplete: 'off',
      'aria-invalid': state.formError ? 'true' : null, 'aria-describedby': 'reason-error',
      oninput: (e) => { state.draft = e.target.value; } });
    input.value = state.draft;
    return el('form', { class: 'decision-form', onsubmit: (e) => { e.preventDefault(); exclude(r.no, id); },
      onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); cancelEdit(id); } } },
      el('label', { for: 'reason' }, `Vì sao loại #${r.no}? (bắt buộc)`),
      input,
      el('div', { class: 'chips' }, QUICK_REASONS.map((text) => el('button', { type: 'button', class: 'chip',
        onclick: () => { state.draft = text; input.value = text; input.focus(); } }, text))),
      el('p', { class: 'form-error', id: 'reason-error' }, state.formError),
      el('div', { class: 'row' },
        el('button', { type: 'submit', class: 'btn small cut-fill' }, `Loại ${num(r.minutes)} phút`),
        el('button', { type: 'button', class: 'btn small', onclick: () => cancelEdit(id) }, 'Thôi')));
  }

  // Một dòng trong phép cộng dọc: số bản ghi, nội dung, số phút.
  function line(r, place, tag) {
    const out = state.review.isExcluded(r.no);
    return el('li', { class: `line${out ? ' is-out' : ''}${r.result === 'WARNING' ? ' is-warning' : ''}${state.struck === r.no ? ' just-struck' : ''}` },
      el('button', { type: 'button', class: 'line-no', 'aria-label': `Xem bản ghi ${r.no} trong bảng`,
        onclick: () => goToRow(r.no) }, `#${r.no}`),
      el('span', { class: 'line-text' }, r.task, el('small', {}, `${r.date}, ${r.owner}, ${r.project}`),
        tag ? el('small', { class: 'line-tag' }, tag) : null),
      el('span', { class: 'line-min' }, el('span', { class: 'mark' }, num(r.minutes))),
      decision(r, place));
  }

  // ---------- Các vùng trên trang ----------

  function renderEquation(approved) {
    const s = state.result.summary;
    const figure = (cls, label, trace, value, ...below) => el('div', { class: `figure ${cls}` },
      el('span', { class: 'figure-label' }, label),
      traceButton(trace, 'figure-value', `${label}: ${value} phút. Xem phép cộng`, value), ...below);
    const total = (measure) => ({ type: 'total', measure });
    $('equation').replaceChildren(
      figure('', 'Tổng gốc', total('minutes'), num(s.minutes),
        el('span', { class: 'figure-sub' },
          traceButton(total('noDup'), 'sub-value', `Nếu bỏ bản trùng: ${num(s.minutesNoDup)} phút. Xem phép cộng`, num(s.minutesNoDup)),
          ' nếu bỏ bản trùng')),
      el('span', { class: 'op', 'aria-hidden': 'true' }, '−'),
      figure('is-cut', 'Đã loại', { type: 'excluded' }, num(approved.excludedMinutes),
        el('span', { class: 'figure-sub' }, `${num(approved.excludedCount)} bản ghi`)),
      el('span', { class: 'op', 'aria-hidden': 'true' }, '='),
      figure('is-approved', 'Tổng đã duyệt', total('approved'), num(approved.minutes),
        el('span', { class: 'figure-sub' }, `phút, tức ${hours(approved.minutes)}`)),
    );
    const jump = (cls, n, text, act) => el('button', { type: 'button', class: `jump ${cls}`, onclick: act },
      el('b', {}, num(n)), ` ${text}`);
    $('counts').replaceChildren(
      jump('', s.valid, 'bản ghi hợp lệ', () => showFilter('all')),
      jump('is-error', s.errors, 'bản ghi lỗi, không tính', () => showFilter('ERROR')),
      jump('is-warning', s.warnings, 'cảnh báo', () => $('inbox').scrollIntoView({ block: 'start' })),
    );
  }

  // Nhịp làm việc: mỗi người một ô, mỗi ngày một cột, mỗi khúc là một bản ghi.
  function renderPeople(approved) {
    const { owners } = state.result;
    const days = [...new Set(counted().map((r) => r.date))].sort();
    const cells = new Map();
    for (const r of counted()) {
      const k = `${groupKey(r.owner)}|${r.date}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(r);
    }
    let top = LIMIT;
    for (const records of cells.values()) top = Math.max(top, sum(records));
    const scale = top * 1.2; // chừa chỗ cho số ở đầu cột
    const few = days.length <= 7;

    const column = (i, label, date) => {
      const records = cells.get(`${groupKey(label)}|${date}`);
      const axis = el('span', { class: 'day-label' }, few ? shortDate(date) : '');
      if (!records) return el('span', { class: 'day is-empty' }, el('span', { class: 'bar' }), axis);
      const total = sum(records);
      const over = total > LIMIT;
      return traceButton({ type: 'day', i, date }, `day${over ? ' is-over' : ''}`,
        `${label}, ngày ${shortDate(date)}: ${num(total)} phút${over ? ', quá tải' : ''}`,
        el('span', { class: 'bar' },
          records.map((r) => el('span', { style: `height:${(r.minutes / scale) * 100}%`,
            class: `seg${r.result === 'WARNING' ? ' is-warning' : ''}${state.review.isExcluded(r.no) ? ' is-out' : ''}` })),
          few ? el('span', { class: 'bar-total' }, num(total)) : null),
        axis);
    };

    $('people').classList.toggle('is-fresh', state.fresh);
    $('people').replaceChildren(...owners.slice(0, state.people).map((g, i) => el('li', { class: 'person', style: `--i:${Math.min(i, 8)}` },
      el('div', { class: 'person-head' },
        el('h3', {}, g.label, el('small', {}, `${num(g.count)} bản ghi`)),
        traceButton({ type: 'owner', i, measure: 'approved' }, 'person-total',
          `${g.label}, đã duyệt: ${num(approved.owners[i].minutes)} phút. Xem phép cộng`,
          num(approved.owners[i].minutes), el('small', {}, 'đã duyệt'))),
      el('div', { class: `days${few ? '' : ' is-dense'}`, style: `--limit:${LIMIT / scale}` },
        el('span', { class: 'limit' }, i === 0 ? el('span', {}, `${LIMIT} phút`) : null),
        days.map((d) => column(i, g.label, d))),
      few ? null : el('div', { class: 'day-range' }, el('span', {}, shortDate(days[0])), el('span', {}, shortDate(days[days.length - 1]))),
      el('div', { class: 'person-foot' },
        traceButton({ type: 'owner', i, measure: 'minutes' }, '', `${g.label}, tổng gốc: ${num(g.minutes)} phút. Xem phép cộng`,
          'Gốc ', el('b', {}, num(g.minutes))),
        traceButton({ type: 'owner', i, measure: 'noDup' }, '', `${g.label}, nếu bỏ bản trùng: ${num(g.minutesNoDup)} phút. Xem phép cộng`,
          'Bỏ trùng ', el('b', {}, num(g.minutesNoDup)))))));
    const left = owners.length - state.people;
    $('more-people').hidden = left <= 0;
    $('more-people').textContent = `Hiện thêm ${num(Math.min(left, PEOPLE_PAGE))} người (còn ${num(left)})`;
    $('people-empty').hidden = owners.length > 0;
  }

  function renderInbox() {
    const { warnings, records } = state.result;
    const flagged = records.filter((r) => r.result === 'WARNING').length;
    const out = state.review.log().length;
    $('inbox-status').textContent = warnings.length
      ? `Đã loại ${num(out)} trên ${num(flagged)} bản ghi bị cảnh báo. Không bấm gì nghĩa là giữ.`
      : 'Không có cảnh báo nào. Tổng gốc dùng được ngay.';
    $('warnings').replaceChildren(...warnings.slice(0, state.warnings).map((w, i) => {
      const x = explainWarning(w);
      const extra = x.records.length - CARD_LINES;
      const trace = { type: 'warning', i };
      return el('li', { class: 'card' },
        el('div', { class: 'card-head' }, el('span', { class: 'tag is-warning' }, WARNING_NAMES[w.type] || w.type),
          el('h3', {}, x.title)),
        el('p', {}, x.note),
        el('ul', { class: 'lines' }, x.records.slice(0, CARD_LINES).map((r) =>
          line(r, `w${i}`, x.origin === r ? 'bản đầu tiên' : null))),
        traceButton(trace, 'link', `Mở phiếu của cảnh báo: ${x.title}`,
          extra > 0 ? `Xem cả ${num(x.records.length)} bản ghi` : 'Mở phiếu'));
    }));
    const left = warnings.length - state.warnings;
    $('more-warnings').hidden = left <= 0;
    $('more-warnings').textContent = `Hiện thêm ${num(Math.min(left, WARNING_PAGE))} cảnh báo (còn ${num(left)})`;
    $('export-log').disabled = out === 0;
  }

  function renderProjects(approved) {
    const { projects } = state.result;
    const max = Math.max(1, ...projects.map((g) => g.minutes));
    $('projects').replaceChildren(...projects.map((g, i) => {
      const cell = (measure, value) => el('td', { class: 'n' }, traceButton({ type: 'project', i, measure }, '',
        `${g.label}, ${MEASURES[measure].toLowerCase()}: ${num(value)} phút. Xem phép cộng`, num(value)));
      const ok = approved.projects[i].minutes;
      return el('tr', {},
        el('th', { scope: 'row' }, g.label, el('small', {}, `${num(g.count)} bản ghi`),
          el('span', { class: 'meter' }, el('span', { class: 'meter-all', style: `width:${(g.minutes / max) * 100}%` },
            el('span', { style: `width:${g.minutes ? (ok / g.minutes) * 100 : 0}%` })))),
        cell('minutes', g.minutes), cell('noDup', g.minutesNoDup), cell('approved', ok));
    }));
    $('projects-empty').hidden = projects.length > 0;
  }

  function renderSlip() {
    const trace = state.slip;
    $('slip').hidden = !trace;
    document.body.classList.toggle('has-slip', Boolean(trace));
    if (!trace) return;
    const v = slipOf(trace);
    $('slip-title').textContent = v.title;
    $('slip-measures').hidden = !v.measured;
    $('slip-measures').replaceChildren(...(v.measured ? Object.entries(MEASURES).map(([measure, name]) =>
      el('button', { type: 'button', 'data-f': `m${measure}`, 'aria-pressed': String(trace.measure === measure),
        onclick: () => { state.slip = { ...trace, measure }; state.editing = null; render(); } }, name)) : []));
    const rest = v.records.slice(SLIP_LINES);
    $('slip-lines').replaceChildren(
      ...v.records.slice(0, SLIP_LINES).map((r) => line(r, 'slip', v.origin === r ? 'bản đầu tiên' : null)),
      ...(rest.length ? [el('li', { class: 'line' }, el('span', { class: 'line-no' }, '…'),
        el('span', { class: 'line-text' }, `${num(rest.length)} bản ghi nữa`),
        el('span', { class: 'line-min' }, num(sum(rest))))] : []));
    const hasTotal = v.total !== undefined;
    $('slip-total').hidden = !hasTotal;
    if (hasTotal) {
      const ok = sum(v.records) === v.total;
      $('slip-total').replaceChildren(
        el('span', {}, `Cộng ${num(v.records.length)} bản ghi`, v.check
          ? el('small', { class: ok ? 'is-ok' : 'is-off' }, ok ? '✓ khớp số trên trang' : '✗ lệch số trên trang') : null),
        el('strong', {}, num(v.total), el('small', {}, hours(v.total))));
    }
    $('slip-note').textContent = v.note || '';
    $('copy').hidden = !hasTotal;
  }

  function filtered(filter) {
    const { records } = state.result;
    if (filter === 'all') return records;
    if (filter === 'excluded') return records.filter((r) => state.review.isExcluded(r.no));
    return records.filter((r) => r.result === filter);
  }

  function row(r) {
    const text = (value) => (value === '' ? el('span', { class: 'missing' }, 'trống') : String(value));
    const cls = [`is-${r.result.toLowerCase()}`, state.review.isExcluded(r.no) && 'is-out',
      state.struck === r.no && 'just-struck'].filter(Boolean).join(' ');
    return el('tr', { class: cls, id: `r${r.no}` },
      el('td', { class: 'c-no' }, `#${r.no}`),
      el('td', { class: 'c-date' }, text(r.date)),
      el('td', { class: 'c-owner' }, text(r.owner)),
      el('td', { class: 'c-task' }, text(r.task), el('small', {}, text(r.project))),
      el('td', { class: 'c-status' }, text(r.status)),
      el('td', { class: 'c-min n' }, el('span', { class: 'mark' }, typeof r.minutes === 'number' ? num(r.minutes) : text(r.minutes))),
      el('td', { class: 'c-result' }, el('span', { class: `tag is-${r.result.toLowerCase()}` }, r.result),
        r.reasons.length ? el('ul', {}, r.reasons.map((x) => el('li', {}, x))) : null),
      el('td', { class: 'c-decision' }, r.result === 'ERROR' ? el('span', { class: 'kept' }, 'Không tính') : decision(r, 'row')));
  }

  function renderLedger() {
    $('filters').replaceChildren(...Object.entries(FILTERS).map(([k, name]) => el('button', { type: 'button',
      'data-f': `filter-${k}`, 'aria-pressed': String(state.filter === k),
      onclick: () => { state.filter = k; state.limit = PAGE; state.editing = null; render(); } },
      name, el('span', {}, num(filtered(k).length)))));
    const records = filtered(state.filter);
    $('rows').replaceChildren(...records.slice(0, state.limit).map(row));
    $('no-rows').hidden = records.length > 0;
    $('no-rows').textContent = state.filter === 'all' ? 'File chỉ có dòng header, chưa có bản ghi nào.' : 'Không có bản ghi nào ở mục này.';
    const left = records.length - state.limit;
    $('more').hidden = left <= 0;
    $('more').textContent = `Hiện thêm ${num(Math.min(left, PAGE))} bản ghi (còn ${num(left)})`;
    $('export-issues').disabled = state.result.records.every((r) => r.result === 'VALID');
  }

  function render() {
    const focused = document.activeElement && document.activeElement.dataset.f;
    const has = Boolean(state.result && state.result.ok);
    for (const id of ['report', 'body', 'clear', 'edit']) $(id).hidden = !has;
    $('source').textContent = has ? `${state.source}, ${num(state.result.records.length)} bản ghi` : '';
    if (!has) {
      $('slip').hidden = true;
      document.body.classList.remove('has-slip');
      return;
    }
    const approved = state.review.totals();
    renderEquation(approved);
    renderPeople(approved);
    renderInbox();
    renderProjects(approved);
    renderLedger();
    renderSlip();
    state.struck = null;
    state.fresh = false;
    const again = focused && byFocusKey(focused);
    if (again) again.focus({ preventScroll: true });
  }

  // ---------- Thao tác ----------

  function showFilter(filter) {
    state.filter = filter;
    state.limit = PAGE;
    render();
    $('ledger').scrollIntoView({ block: 'start' });
    announce(`Bảng đang hiện: ${FILTERS[filter]}`);
  }

  function goToRow(no) {
    if (matchMedia('(max-width: 900px)').matches) state.slip = null; // phiếu che cả màn hình điện thoại
    state.filter = 'all';
    state.limit = Math.max(state.limit, no);
    render();
    const target = $(`r${no}`);
    target.scrollIntoView({ block: 'center' });
    target.classList.add('flash');
  }

  function startEdit(id) {
    Object.assign(state, { editing: id, draft: '', formError: '' });
    render();
    $('reason').focus();
  }

  function settle(id) {
    state.editing = null;
    render();
    const button = byFocusKey(`act${id}`);
    if (button) button.focus({ preventScroll: true });
    else if (state.slip) $('slip-title').focus({ preventScroll: true });
  }

  const cancelEdit = settle;

  function exclude(no, id) {
    try {
      state.review.exclude(no, state.draft);
    } catch (error) {
      state.formError = error.message;
      render();
      $('reason').focus();
      return;
    }
    state.struck = no;
    settle(id);
    announce(`Đã loại bản ghi ${no}. Tổng đã duyệt: ${num(state.review.totals().minutes)} phút.`);
  }

  function restore(no, id) {
    state.review.restore(no);
    settle(id);
    announce(`Đã giữ lại bản ghi ${no}. Tổng đã duyệt: ${num(state.review.totals().minutes)} phút.`);
  }

  // Hỏi lại trước khi mất quyết định đã duyệt.
  function mayDiscard() {
    const n = state.review ? state.review.log().length : 0;
    return n === 0 || confirm(`Bạn đã loại ${n} bản ghi. Phân tích dữ liệu mới hoặc xóa dữ liệu sẽ mất các quyết định này. Tiếp tục?`);
  }

  function showProblem(title, detail) {
    $('problem').replaceChildren(...(title ? [el('strong', {}, title), ' ', detail] : []));
    $('problem').hidden = !title;
  }

  const reset = () => Object.assign(state, blank());

  function openInput(open) {
    $('input').hidden = !open;
    $('edit').setAttribute('aria-expanded', String(open));
    $('edit').textContent = open ? 'Đóng ô CSV' : 'Sửa CSV';
  }

  function load(text, source) {
    if (!mayDiscard()) return;
    reset();
    showProblem();
    $('csv').value = text;
    if (!text.trim()) {
      showProblem('Chưa có dữ liệu.', 'Dán nội dung CSV, mở file từ máy hoặc nạp dữ liệu mẫu.');
      openInput(true);
      render();
      return;
    }
    const result = analyze(text);
    state.result = result;
    state.source = source;
    openInput(!result.ok);
    if (result.ok) {
      state.review = createReview(result);
      state.duplicates = new Set(result.warnings.filter((w) => w.type === 'DUPLICATE').flatMap((w) => w.records));
      state.fresh = true;
      announce(`Đã phân tích ${result.records.length} bản ghi.`);
    } else {
      showProblem('CSV sai cấu trúc, chưa phân tích.',
        `${result.structureError}. File cần đúng sáu cột: date, owner, task, minutes, status, project.`);
    }
    render();
    scrollTo({ top: 0 });
  }

  async function openFile(file) {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    let text;
    try {
      text = new TextDecoder(utf16 ? 'utf-16le' : 'utf-8', { fatal: true }).decode(bytes);
    } catch {
      if (!mayDiscard()) return;
      reset();
      openInput(true);
      showProblem(`Không đọc được ${file.name}.`, 'File không phải UTF-8. Trong Excel, lưu lại bằng kiểu "CSV UTF-8".');
      render();
      return;
    }
    load(text, file.name);
  }

  function download(name, rows) {
    const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = el('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce(`Đã xuất ${name}.`);
  }

  function exportIssues() {
    download('workpulse-loi-canh-bao.csv', [
      ['no', 'result', 'reasons', 'date', 'owner', 'task', 'minutes', 'status', 'project'],
      ...state.result.records.filter((r) => r.result !== 'VALID').map((r) =>
        [r.no, r.result, r.reasons.join('; '), r.date, r.owner, r.task, r.minutes, r.status, r.project]),
    ]);
  }

  function exportLog() {
    download('workpulse-nhat-ky-duyet.csv', [
      ['no', 'decision', 'minutes', 'reason', 'date', 'owner', 'task', 'project'],
      ...state.review.log().map((d) =>
        [d.no, 'Loại', d.minutes, d.reason, d.date, d.owner, d.task, d.project]),
    ]);
  }

  async function copySlip() {
    const v = slipOf(state.slip);
    const name = v.measured ? `${v.title}, ${MEASURES[state.slip.measure].toLowerCase()}` : v.title;
    const text = [`${name}: ${num(v.total)} phút (${hours(v.total)})`,
      ...v.records.map((r) => `#${r.no}  ${r.date}  ${r.owner}  ${r.task} (${r.project}): ${num(r.minutes)} phút`),
      ...(v.note ? [v.note] : [])].join('\n');
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = el('textarea', { class: 'sr-only' });
      area.value = text;
      document.body.append(area);
      area.select();
      ok = document.execCommand('copy');
      area.remove();
    }
    $('copy').textContent = ok ? 'Đã chép' : 'Không chép được';
    announce($('copy').textContent);
    setTimeout(() => { $('copy').textContent = 'Chép giải trình'; }, 1600);
  }

  // ---------- Gắn sự kiện ----------

  $('analyze').onclick = () => load($('csv').value, 'CSV đã dán');
  $('sample').onclick = () => load(SAMPLE, 'Dữ liệu mẫu');
  $('open').onclick = () => $('file').click();
  $('file').onchange = async (e) => { await openFile(e.target.files[0]); e.target.value = ''; };
  $('edit').onclick = () => openInput($('input').hidden);
  $('clear').onclick = () => {
    if (!mayDiscard()) return;
    reset();
    $('csv').value = '';
    showProblem();
    openInput(true);
    render();
    announce('Đã xóa dữ liệu.');
    $('csv').focus();
  };
  $('slip-close').onclick = closeSlip;
  $('copy').onclick = copySlip;
  $('more').onclick = () => { state.limit += PAGE; render(); };
  $('more-people').onclick = () => { state.people += PEOPLE_PAGE; render(); };
  $('more-warnings').onclick = () => { state.warnings += WARNING_PAGE; render(); };
  $('export-issues').onclick = exportIssues;
  $('export-log').onclick = exportLog;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.slip) closeSlip(); });

  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dropping'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
  addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('dropping');
    openFile(e.dataTransfer.files[0]);
  });

  render();
})();
