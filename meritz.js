/* 메리츠 가설동 · 모바일 팩스 + 3개월 재발송 관리
   - 팀원 공유용: 특정 사용자의 드라이브 ID·폴더 ID·고객명을 코드에 두지 않습니다.
   - 각자 자기 Apps Script 웹앱 URL 을 ⚙️ 에 넣으면 자기 드라이브에서 동작합니다. */
(function () {
  'use strict';

  var LS = {
    url: 'meritz_apps_url',
    folder: 'meritz_folder_name',
    hist: 'meritz_hist_v1',
    fax: 'meritz_fax',
    tab: 'meritz_tab',
    sync: 'meritz_last_sync'
  };
  var PER_PERSON = 3;      // 가설동 1인분 = 3장
  var CYCLE_DAYS = 90;     // 3개월
  var SOON_DAYS = 7;       // 만료 임박
  var VERSION = '1.0.7';

  var state = {
    url: '',
    folderName: '메리츠 가설동',
    files: [],
    hist: {},
    tab: 'pending',
    doneFilter: 'all',
    demo: false,
    send: null,          // { id, name, key, pages, bytes, manual }
    split: false,
    expand: {},          // 완료 목록 펼침
    fax: '',
    prefetching: false,
    bytesCache: {},
    guideCode: '',
    lastSync: null,
    connChecked: false
  };

  /* ---------------- 도우미 ---------------- */
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function daysSince(iso) {
    if (!iso) return null;
    var t = new Date(iso);
    if (isNaN(t.getTime())) return null;
    return Math.round((startOfDay(new Date()) - startOfDay(t)) / 86400000);
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }
  function fmtShort(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function toast(msg, ms) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2600);
  }
  function show(el, on) { if (el) el.classList.toggle('hidden', !on); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function downloadBlob(blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1600);
  }

  /* ---------------- 이력 ---------------- */
  function canonicalKey(o) {
    if (!o) return '';
    if (o.id) return 'id:' + o.id;
    if (o.name) return 'name:' + o.name;
    return '';
  }
  function keyOfItem(item) { return canonicalKey(item); }

  function loadLocalHist() {
    var raw = lsGet(LS.hist, '');
    if (!raw) return {};
    try {
      var o = JSON.parse(raw);
      return normalizeHist(o && o.records ? o.records : o);
    } catch (e) { return {}; }
  }
  function normalizeHist(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      var r = obj[k];
      if (!r || typeof r !== 'object') return;
      var ck = canonicalKey(r) || k;
      var prev = out[ck];
      out[ck] = prev ? mergeRec(prev, r) : cloneRec(r, ck);
    });
    return out;
  }
  function cloneRec(r, key) {
    var c = {};
    Object.keys(r).forEach(function (k) { c[k] = r[k]; });
    c._key = key || canonicalKey(c);
    if (!Array.isArray(c.sends)) c.sends = [];
    if (!c.segDone || typeof c.segDone !== 'object') c.segDone = {};
    c.count = Number(c.count) || 0;
    return c;
  }
  function mergeRec(a, b) {
    var key = a._key || canonicalKey(a) || b._key || canonicalKey(b);
    var out = cloneRec(a, key);
    var tb = b.updated ? new Date(b.updated).getTime() : 0;
    var ta = a.updated ? new Date(a.updated).getTime() : 0;
    if (b.sentAt && (!out.sentAt || new Date(b.sentAt) > new Date(out.sentAt))) out.sentAt = b.sentAt;
    out.count = Math.max(Number(a.count) || 0, Number(b.count) || 0);
    out.pages = out.pages || b.pages;
    out.mode = b.mode || out.mode;
    if (tb >= ta && b.note != null && b.note !== '') out.note = b.note;
    else if (out.note == null && b.note != null) out.note = b.note;
    var sends = (a.sends || []).concat(b.sends || []);
    sends.sort(function (x, y) { return new Date(x.at) - new Date(y.at); });
    var seen = {}, uniq = [];
    sends.forEach(function (s) { if (s && s.at && !seen[s.at]) { seen[s.at] = 1; uniq.push(s); } });
    out.sends = uniq.slice(-20);
    out.segDone = Object.assign({}, b.segDone || {}, a.segDone || {});
    out.id = out.id || b.id || '';
    out.name = out.name || b.name || '';
    out.updated = new Date(Math.max(ta, tb) || Date.now()).toISOString();
    return out;
  }
  function persist() {
    if (state.demo) { demo.hist = Object.assign({}, state.hist); return; }
    try {
      localStorage.setItem(LS.hist, JSON.stringify({ v: 1, updated: new Date().toISOString(), records: state.hist }));
    } catch (e) { }
  }
  function findRec(item) {
    if (!item) return null;
    var k = keyOfItem(item);
    if (k && state.hist[k]) return state.hist[k];
    if (item.name) {
      var nk = 'name:' + item.name;
      if (state.hist[nk]) return state.hist[nk];
      var found = null;
      Object.keys(state.hist).forEach(function (key) {
        var r = state.hist[key];
        if (!found && r && r.name === item.name) found = r;
      });
      return found;
    }
    return null;
  }
  function putRec(item, rec) {
    var key = (rec && rec._key) || keyOfItem(item) || 'name:' + (item && item.name) || '';
    if (!key) return null;
    rec._key = key;
    rec.updated = new Date().toISOString();
    state.hist[key] = rec;
    persist();
    return rec;
  }
  function newRec(item) {
    return {
      _key: keyOfItem(item),
      id: (item && item.id) || '',
      name: (item && item.name) || '',
      sentAt: '',
      count: 0,
      pages: (item && item.pages) || 0,
      note: '',
      sends: [],
      segDone: {}
    };
  }
  function isDone(r) { return !!(r && r.sentAt); }

  /* ---------------- D-day ---------------- */
  function ddInfo(rec) {
    if (!rec || !rec.sentAt) return null;
    var days = daysSince(rec.sentAt);
    if (days == null) return null;
    var remain = CYCLE_DAYS - days;
    var cls = '', label = '';
    if (remain > SOON_DAYS) { label = 'D-' + remain; }
    else if (remain > 0) { cls = 'soon'; label = 'D-' + remain; }
    else if (remain === 0) { cls = 'due'; label = '오늘 재발송'; }
    else { cls = 'due'; label = '재발송 필요 · ' + (-remain) + '일 경과'; }
    return { days: days, remain: remain, cls: cls, label: label, need: remain <= SOON_DAYS };
  }
  function pagesLabel(pages) {
    var p = Number(pages) || 0;
    if (!p) return '페이지 확인 중';
    if (p >= PER_PERSON && p % PER_PERSON === 0) return p + 'p · ' + (p / PER_PERSON) + '명분';
    return p + 'p';
  }
  function pagesBadge(pages) {
    var p = Number(pages) || 0;
    if (!p) return '<span class="pg">p?</span>';
    return '<span class="pg' + (p > PER_PERSON ? ' multi' : '') + '">' + esc(pagesLabel(p)) + '</span>';
  }

  /* ---------------- Apps Script 연결 ---------------- */
  function withFolder(qs) {
    var f = (state.folderName || '').trim();
    return qs + (f ? '&folder=' + encodeURIComponent(f) : '');
  }
  function apiUrl(action, extra) {
    var base = (state.url || '').trim();
    if (!base) throw new Error('드라이브 연결이 필요합니다.');
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + withFolder('action=' + action + (extra || ''));
  }
  function jsonp(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var cb = 'mzcb_' + Math.random().toString(36).slice(2);
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () { finish(new Error('시간 초과')); }, timeoutMs || 20000);
      function finish(err, data) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        if (err) reject(err); else resolve(data);
      }
      window[cb] = function (data) { finish(null, data); };
      script.onerror = function () { finish(new Error('연결 실패')); };
      script.src = url + '&callback=' + cb + '&_=' + Date.now();
      document.body.appendChild(script);
    });
  }
  function apiCall(action, extra, timeout) {
    return jsonp(apiUrl(action, extra), timeout).then(function (d) {
      if (!d || d.ok !== true) throw new Error((d && d.error) || '응답을 읽지 못했습니다.');
      return d;
    });
  }

  function ping() {
    return apiCall('ping', '', 20000);
  }
  function apiList() {
    return apiCall('list', '', 25000).then(function (d) { return d; });
  }
  function apiFile(id) {
    return apiCall('file', '&id=' + encodeURIComponent(id), 60000);
  }
  function apiMark(rec, item) {
    var q = '&id=' + encodeURIComponent(rec.id || (item && item.id) || '') +
      '&name=' + encodeURIComponent(rec.name || (item && item.name) || '') +
      '&date=' + encodeURIComponent(rec.sentAt || new Date().toISOString()) +
      '&mode=' + encodeURIComponent(rec.mode || 'whole') +
      '&pages=' + encodeURIComponent(rec.pages || 0);
    return apiCall('mark', q, 20000);
  }
  function apiUnmark(rec) {
    var q = '&id=' + encodeURIComponent(rec.id || '') + '&name=' + encodeURIComponent(rec.name || '');
    return apiCall('unmark', q, 20000);
  }
  function apiNote(rec) {
    var q = '&id=' + encodeURIComponent(rec.id || '') + '&name=' + encodeURIComponent(rec.name || '') +
      '&note=' + encodeURIComponent(rec.note || '');
    return apiCall('note', q, 20000);
  }
  function apiPages(rec) {
    var q = '&id=' + encodeURIComponent(rec.id || '') + '&name=' + encodeURIComponent(rec.name || '') +
      '&pages=' + encodeURIComponent(rec.pages || 0);
    return apiCall('pages', q, 20000);
  }
  /* 서버 저장은 실패해도 화면은 그대로 (이 기기 기록 유지) */
  function pushRemote(fn) {
    if (state.demo || !state.url) return;
    fn().catch(function () { toast('드라이브 저장 실패 — 이 기기에만 기록했습니다.', 3200); });
  }

  /* ---------------- 데모 ---------------- */
  var demo = { cache: {}, files: null, hist: null };

  function demoSeed() {
    var now = Date.now();
    var d185 = new Date(now - 185 * 86400000).toISOString();
    var d95 = new Date(now - 95 * 86400000).toISOString();
    var d87 = new Date(now - 87 * 86400000).toISOString();
    demo.files = [
      { id: 'demo-a', name: '20261205_김민수_가설동.pdf', pages: 3, size: 51200, updatedText: '12/5 09:12' },
      { id: 'demo-e', name: '20261205_이가족_가설동_5명합본.pdf', pages: 15, size: 186000, updatedText: '12/5 10:02' },
      { id: 'demo-b', name: '20260901_박정호_가설동_5명합본.pdf', pages: 15, size: 181000, updatedText: '9/1 08:40' },
      { id: 'demo-c', name: '20260910_최서연_가설동.pdf', pages: 6, size: 96000, updatedText: '9/10 14:21' }
    ];
    demo.hist = {};
    demo.hist['id:demo-b'] = {
      _key: 'id:demo-b', id: 'demo-b', name: '20260901_박정호_가설동_5명합본.pdf',
      sentAt: d95, count: 2, mode: 'whole', pages: 15, note: '5명 합본 · 통째로 발송',
      sends: [{ at: d185, mode: 'whole' }, { at: d95, mode: 'whole' }], segDone: {}
    };
    demo.hist['id:demo-c'] = {
      _key: 'id:demo-c', id: 'demo-c', name: '20260910_최서연_가설동.pdf',
      sentAt: d87, count: 1, mode: 'split', pages: 6, note: '',
      sends: [{ at: d87, mode: 'split' }], segDone: { 0: true, 1: true }
    };
  }

  function demoDoc(pages) {
    var P = window.PDFLib;
    return P.PDFDocument.create().then(function (doc) {
      return doc.embedFont(P.StandardFonts.Helvetica).then(function (font) {
        return doc.embedFont(P.StandardFonts.HelveticaBold).then(function (bold) {
          for (var i = 0; i < pages; i++) {
            var page = doc.addPage([595, 842]);
            var red = P.rgb(0.847, 0.106, 0.235);
            page.drawRectangle({ x: 0, y: 762, width: 595, height: 80, color: red });
            page.drawText('MERITZ Fire & Marine', { x: 42, y: 806, size: 20, font: bold, color: P.rgb(1, 1, 1) });
            page.drawText('Consent to Collection and Use of Personal Information (DEMO)', { x: 42, y: 782, size: 10, font: font, color: P.rgb(1, 1, 1) });
            page.drawText('Page ' + (i + 1) + ' / ' + pages, { x: 42, y: 720, size: 13, font: bold, color: P.rgb(0.1, 0.15, 0.22) });
            page.drawText('Customer: KIM MINSU (demo data)', { x: 42, y: 695, size: 11, font: font, color: P.rgb(0.35, 0.42, 0.5) });
            var y = 650;
            for (var k = 0; k < 10; k++) {
              page.drawText('1.' + (k + 1) + '  I agree to the collection and use of the items described above.  [  ] agree', {
                x: 42, y: y, size: 10, font: font, color: P.rgb(0.2, 0.26, 0.34)
              });
              y -= 26;
            }
            page.drawText('FAX 0505-000-0000 (demo)', { x: 42, y: 60, size: 10, font: font, color: P.rgb(0.55, 0.6, 0.68) });
          }
          return doc.save();
        });
      });
    });
  }
  function demoBytes(id) {
    if (demo.cache[id]) return Promise.resolve(demo.cache[id]);
    var f = (demo.files || []).filter(function (x) { return x.id === id; })[0];
    var pages = f && f.pages ? f.pages : 3;
    return demoDoc(pages).then(function (bytes) { demo.cache[id] = bytes; return bytes; });
  }

  /* ---------------- PDF ---------------- */
  function base64ToBytes(b64) {
    var bin = atob(b64);
    var len = bin.length;
    var out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pageCount(bytes) {
    if (!window.PDFLib) return Promise.reject(new Error('PDF 도구를 불러오지 못했습니다.'));
    return window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
      .then(function (doc) { return doc.getPageCount(); });
  }
  function bytesFor(item) {
    if (!item) return Promise.reject(new Error('파일이 없습니다.'));
    if (item.manualFile) {
      return item.manualFile.arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    }
    if (state.demo) return demoBytes(item.id);
    if (state.bytesCache[item.id]) return Promise.resolve(state.bytesCache[item.id]);
    return apiFile(item.id).then(function (d) {
      var bytes = base64ToBytes(d.data);
      state.bytesCache[item.id] = bytes;
      var keys = Object.keys(state.bytesCache);
      if (keys.length > 4) delete state.bytesCache[keys[0]];
      if (!item.pages) item.pages = 0;
      return bytes;
    });
  }
  function slicePdf(bytes, from, to) {   // 0-based, [from, to)
    var P = window.PDFLib;
    return P.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }).then(function (src) {
      return P.PDFDocument.create().then(function (out) {
        var idx = [];
        for (var i = from; i < to; i++) idx.push(i);
        return out.copyPages(src, idx).then(function (pages) {
          pages.forEach(function (p) { out.addPage(p); });
          return out.save();
        });
      });
    }).then(function (b) { return new Blob([b], { type: 'application/pdf' }); });
  }

  /* ---------------- 그리기 ---------------- */
  function render() {
    var pending = pendingItems();
    var done = doneItems();
    var needs = done.filter(function (d) { return d.dd && d.dd.need; });

    $('#cntPending').textContent = pending.length;
    $('#cntDone').textContent = done.length;
    $('#pendingBadge').textContent = pending.length + '건';
    $('#doneBadge').textContent = done.length + '건';
    $('#chipResend').textContent = needs.length;

    show($('#connectBanner'), !state.demo && !state.url);
    show($('#demoBanner'), state.demo);
    show($('#resendBanner'), needs.length > 0);
    $('#resendCount').textContent = needs.length;

    var hint = $('#pendingHint');
    var pendingHint = state.demo
      ? '데모 모드입니다. <b>보내기</b>를 누르면 실제 PDF가 만들어져 공유/저장까지 확인할 수 있습니다.'
      : (!state.url ? '상단 <b>⚙️</b> 에서 구글 드라이브를 연결하면 <b>메리츠 가설동</b> 폴더의 PDF가 자동으로 뜹니다.'
        : '<b>' + esc(state.folderName) + '</b> 폴더를 보고 있습니다. 새 PDF를 올린 뒤 <b>🔄</b> 를 누르면 목록이 갱신됩니다.');
    hint.innerHTML = pendingHint;

    renderPending(pending);
    renderDone(done);
    setTab(state.tab, true);
  }

  function pendingItems() {
    var out = [];
    (state.files || []).forEach(function (f) {
      var r = findRec(f);
      if (!isDone(r)) out.push({ id: f.id, name: f.name, pages: (r && r.pages) || f.pages || 0, updatedText: f.updatedText, rec: r });
    });
    return out;
  }

  function doneItems() {
    var byName = {};
    (state.files || []).forEach(function (f) { if (f.name) byName[f.name] = f; });
    var out = [];
    Object.keys(state.hist).forEach(function (k) {
      var r = state.hist[k];
      if (!isDone(r)) return;
      var f = (r.id && (state.files || []).filter(function (x) { return x.id === r.id; })[0]) || byName[r.name] || null;
      out.push({
        key: k,
        id: r.id || (f && f.id) || '',
        name: r.name || (f && f.name) || '(이름 없음)',
        pages: r.pages || (f && f.pages) || 0,
        updatedText: f && f.updatedText,
        rec: r,
        dd: ddInfo(r)
      });
    });
    out.sort(function (a, b) {
      var an = a.dd && a.dd.need ? 0 : 1, bn = b.dd && b.dd.need ? 0 : 1;
      if (an !== bn) return an - bn;
      if (a.dd && b.dd) return a.dd.remain - b.dd.remain;
      return new Date(b.rec.sentAt) - new Date(a.rec.sentAt);
    });
    return out;
  }

  function renderPending(items) {
    var box = $('#pendingList');
    box.innerHTML = '';
    if (!items.length) {
      var msg = state.demo ? '데모 대기 파일이 없습니다.'
        : (!state.url ? '구글 드라이브를 연결하면 발송 대기 PDF가 여기에 뜹니다.'
          : '발송 대기 중인 PDF가 없습니다.<br><span>새 PDF를 <b>' + esc(state.folderName) + '</b> 폴더에 올리고 🔄 를 눌러 주세요.</span>');
      box.innerHTML = '<div class="empty">' + msg + '</div>';
      return;
    }
    items.forEach(function (it) {
      var el = document.createElement('div');
      el.className = 'fitem';
      el.innerHTML =
        '<div class="body">' +
        '<span class="nm">' + esc(it.name) + '</span>' +
        '<div class="mt">' + pagesBadge(it.pages) + (it.updatedText ? '<span>' + esc(it.updatedText) + '</span>' : '') +
        (it.rec && it.rec.note ? '<span>📝 ' + esc(it.rec.note) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="acts">' +
        '<button type="button" class="btn primary" data-act="send">📤 보내기</button>' +
        '<button type="button" class="btn ghost" data-act="mark">✅ 발송 완료</button>' +
        '</div>';
      el.querySelector('[data-act="send"]').addEventListener('click', function () { openSend(it); });
      el.querySelector('[data-act="mark"]').addEventListener('click', function () {
        markSent(it, 'whole', { silentSheet: true });
      });
      box.appendChild(el);
    });
  }

  function renderDone(items) {
    var box = $('#doneList');
    var f = state.doneFilter;
    var list = items.filter(function (it) {
      if (f === 'resend') return !!(it.dd && it.dd.need);
      if (f === 'soon') return it.dd && it.dd.remain > 0 && it.dd.remain <= SOON_DAYS;
      return true;
    });
    $$('#doneChips .chip').forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-f') === f); });

    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div class="empty">' + (items.length ? '조건에 맞는 항목이 없습니다.' : '아직 발송 완료한 파일이 없습니다.<br><span>보내고 <b>✅ 발송 완료</b>를 누르면 여기로 옮겨집니다.</span>') + '</div>';
      return;
    }
    list.forEach(function (it) {
      var r = it.rec;
      var el = document.createElement('div');
      el.className = 'fitem';
      var noteLine = r.note ? '<div class="mt"><span>📝 ' + esc(r.note) + '</span></div>' : '';
      el.innerHTML =
        '<div class="body">' +
        '<span class="nm">' + esc(it.name) + '</span>' +
        '<div class="mt">' +
        (it.dd ? '<span class="dd ' + it.dd.cls + '">' + esc(it.dd.label) + '</span>' : '') +
        pagesBadge(it.pages) +
        '<span>발송 ' + esc(fmtShort(r.sentAt)) + (it.dd ? ' · ' + it.dd.days + '일 경과' : '') + ' · ' + (r.count || 1) + '회</span>' +
        '</div>' + noteLine +
        '</div>' +
        '<div class="acts">' +
        '<button type="button" class="btn primary" data-act="resend">📤 재발송</button>' +
        '<button type="button" class="btn ghost" data-act="more">⋯</button>' +
        '</div>';
      el.querySelector('[data-act="resend"]').addEventListener('click', function () { openSend(it); });
      el.querySelector('[data-act="more"]').addEventListener('click', function () { toggleMore(it); });
      box.appendChild(el);

      if (state.expand[it.key]) {
        var ex = document.createElement('div');
        ex.className = 'fitem';
        ex.style.display = 'block';
        ex.style.background = '#fafbfd';
        var hist = (r.sends || []).slice(-5).reverse().map(function (s) {
          return '<div style="font-size:11.8px;color:#5d6b7d">· ' + esc(fmtDate(s.at)) + ' · ' + (s.mode === 'split' ? '3장씩 나눠서' : '통째로') + '</div>';
        }).join('') || '<div style="font-size:11.8px;color:#93a1b4">발송 기록이 없습니다.</div>';
        ex.innerHTML =
          '<div style="font-size:12px;font-weight:800;color:#40536c;margin-bottom:6px">발송 이력 ' + (r.count || 1) + '회</div>' + hist +
          '<div class="row" style="margin-top:9px">' +
          '<button type="button" class="btn line sm" data-act="note" style="flex:1">📝 메모</button>' +
          '<button type="button" class="btn ghost sm" data-act="undo" style="flex:1">↩ 발송 대기로</button>' +
          '</div>';
        ex.querySelector('[data-act="note"]').addEventListener('click', function () { openNote(it); });
        ex.querySelector('[data-act="undo"]').addEventListener('click', function () { undoDone(it); });
        box.appendChild(ex);
      }
    });
  }

  function toggleMore(it) {
    state.expand[it.key] = !state.expand[it.key];
    render();
  }

  function setTab(tab, skipSave) {
    state.tab = tab === 'done' ? 'done' : 'pending';
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === state.tab); });
    show($('#panePending'), state.tab === 'pending');
    show($('#paneDone'), state.tab === 'done');
    if (!skipSave) lsSet(LS.tab, state.tab);
  }

  /* ---------------- 목록 불러오기 ---------------- */
  async function loadFiles(opts) {
    opts = opts || {};
    if (state.demo) {
      if (!demo.files) demoSeed();
      state.files = demo.files.slice();
      state.hist = normalizeHist(Object.assign({}, demo.hist, state.hist));
      render();
      return;
    }
    if (!state.url) {
      state.files = [];
      render();
      return;
    }
    try {
      var d = await apiList();
      var files = d.files || [];
      files.forEach(function (f) { delete f.hist; });
      state.files = files;
      (d.files || []).forEach(function (f) {
        if (f.hist) {
          var ck = canonicalKey(f);
          state.hist[ck] = mergeRec(state.hist[ck] || {}, f.hist);
          state.hist[ck]._key = ck;
        }
        if (f.pages) {
          var r = findRec(f);
          if (r) r.pages = f.pages;
        }
      });
      state.hist = normalizeHist(state.hist);
      persist();
      state.lastSync = new Date().toISOString();
      lsSet(LS.sync, state.lastSync);
      render();
      prefetchPages();
    } catch (e) {
      render();
      if (!opts.silent) toast('목록을 불러오지 못했습니다 — ' + (e.message || '연결 실패'), 3200);
    }
  }

  /* 목록에 15p·5명분 배지가 보이도록 페이지 수를 조용히 확인 (작은 파일부터 몇 개만) */
  async function prefetchPages() {
    if (state.prefetching || state.demo) return;
    if (!state.url) return;
    var targets = (state.files || []).filter(function (f) { return !(Number(f.pages) > 0) && (!f.size || f.size < 2500000); }).slice(0, 4);
    if (!targets.length) return;
    state.prefetching = true;
    for (var i = 0; i < targets.length; i++) {
      var f = targets[i];
      try {
        var bytes = await bytesFor(f);
        var n = await pageCount(bytes);
        f.pages = n;
        var r = findRec(f) || newRec(f);
        if (!r.pages) { r.pages = n; putRec(f, r); }
        pushRemote(function () { return apiPages(r); });
        renderPending(pendingItems());
      } catch (e) { /* 다음 파일 */ }
    }
    state.prefetching = false;
    render();
  }

  /* ---------------- 발송 준비 ---------------- */
  async function openSend(item) {
    var it = {
      id: item.id || '',
      name: item.name || '가설동.pdf',
      pages: Number(item.pages) || 0,
      updatedText: item.updatedText || '',
      manualFile: item.manualFile || null,
      rec: item.rec || findRec(item) || null
    };
    state.send = it;
    state.split = false;
    state.previewUrl = null;
    show($('#postShare'), false);
    show($('#previewBox'), false);
    openSheet('sheetSend');
    $('#sendName').textContent = it.name;
    $('#sendMeta').textContent = (it.manualFile ? '이 기기에서 고른 파일' : (state.demo ? '데모 파일' : state.folderName + ' 폴더')) + ' · 불러오는 중…';
    $('#sendFacts').style.opacity = '.4';
    $('#sendBody').scrollTop = 0;
    try {
      var bytes = await bytesFor(it);
      it.bytes = bytes;
      var n = it.pages || await pageCount(bytes);
      it.pages = n;
      var r = findRec(it) || newRec(it);
      if (!r.pages) { r.pages = n; putRec(it, r); pushRemote(function () { return apiPages(r); }); }
      fillSendSheet(it, r);
      refreshListQuiet();
    } catch (e) {
      $('#sendMeta').textContent = '파일을 열지 못했습니다 — ' + (e.message || '');
      toast(e.message || '파일을 열지 못했습니다.', 3200);
    }
  }

  function fillSendSheet(it, r) {
    var pages = Number(it.pages) || 0;
    $('#sendMeta').textContent = pagesLabel(pages) + (it.updatedText ? ' · ' + it.updatedText : '');
    $('#factPages').innerHTML = esc(pagesLabel(pages)) + (pages > PER_PERSON && pages % PER_PERSON === 0 ? ' <small>(' + PER_PERSON + 'p 기준)</small>' : '');
    $('#factCount').textContent = (r.count || 0) + '회';
    $('#factLast').textContent = r.sentAt ? fmtDate(r.sentAt) + ' (' + (ddInfo(r) ? ddInfo(r).label : '') + ')' : '아직 없음';
    $('#factNote').textContent = r.note || '—';
    $('#sendFacts').style.opacity = '1';

    var canSplit = pages > PER_PERSON;
    show($('#splitRow'), canSplit);
    $('#splitHint').textContent = canSplit
      ? '1인분 ' + PER_PERSON + '장 기준으로 ' + Math.ceil(pages / PER_PERSON) + '명분입니다. 통째로 보내려면 꺼 두세요.'
      : '';
    $('#chkSplit').checked = !!state.split;
    show($('#segBox'), canSplit && state.split);
    show($('#wholeBox'), !state.split);
    $('#btnShare').style.display = state.split ? 'none' : '';

    if (state.split) buildSegments(it, r);
    else {
      $('#sendHint').innerHTML = '메리츠는 <b>서명이 필요 없습니다.</b> PDF 그대로 모바일 팩스에 넘기면 됩니다.';
    }
    updateFaxShow();
  }

  function buildSegments(it, r) {
    var pages = Number(it.pages) || 0;
    var box = $('#segList');
    box.innerHTML = '';
    var total = Math.ceil(pages / PER_PERSON);
    for (var i = 0; i < total; i++) {
      (function (i) {
        var from = i * PER_PERSON + 1;
        var to = Math.min((i + 1) * PER_PERSON, pages);
        var done = !!(r.segDone && r.segDone[i]);
        var el = document.createElement('div');
        el.className = 'seg' + (done ? ' done' : '');
        el.innerHTML =
          '<span class="tick">' + (done ? '✓' : '') + '</span>' +
          '<span class="who">' + (i + 1) + '인분 <small>' + from + '–' + to + 'p (' + (to - from + 1) + '장)</small></span>' +
          '<button type="button" class="btn eye" data-act="eye">미리보기</button>' +
          '<button type="button" class="btn primary" data-act="seg">보내기</button>';
        el.querySelector('[data-act="eye"]').addEventListener('click', function () { previewSegment(it, from - 1, to); });
        el.querySelector('[data-act="seg"]').addEventListener('click', function () { shareSegment(it, i, from, to); });
        box.appendChild(el);
      })(i);
    }
    $('#sendHint').innerHTML = '필요한 <b>1인분(3장)</b>만 골라 <b>보내기</b>를 누르세요. 5명 합본이면 5번 보내면 됩니다.';
  }

  async function shareWhole() {
    var it = state.send;
    if (!it || !it.bytes) { toast('PDF를 아직 불러오지 못했습니다.'); return; }
    var blob = new Blob([it.bytes], { type: 'application/pdf' });
    await doShare(blob, it.name);
  }

  async function shareSegment(it, i, from, to) {
    if (!it.bytes) { toast('PDF를 아직 불러오지 못했습니다.'); return; }
    toast((i + 1) + '인분(' + from + '–' + to + 'p)을 준비하는 중…', 1600);
    try {
      var blob = await slicePdf(it.bytes, from - 1, to);
      var base = it.name.replace(/\.pdf$/i, '');
      var res = await doShare(blob, base + '_' + from + '-' + to + 'p.pdf');
      if (res === 'shared' || res === 'saved') {
        var r = findRec(it) || newRec(it);
        r.segDone = r.segDone || {};
        r.segDone[i] = true;
        putRec(it, r);
        state.send.rec = r;
        fillSendSheet(it, r);
      }
    } catch (e) {
      toast(e.message || '나누지 못했습니다.', 3200);
    }
  }

  /* 휴대폰에서만 공유 시트를 쓴다. PC 브라우저는 canShare 가 true 여도 OS 공유창이 떠
     모바일팩스로 넘길 수 없으므로, PC 에서는 PDF 다운로드로 안내한다. */
  function canShareFiles(file) {
    var ua = navigator.userAgent || '';
    var mobile = /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(ua) ||
      (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
    if (!mobile || !file || !navigator.canShare) return false;
    try { return navigator.canShare({ files: [file] }); } catch (e) { return false; }
  }

  async function doShare(blob, name) {
    var fax = (state.fax || '').trim();
    if (fax) {
      var ok = await copyText(fax);
      if (ok) toast('팩스번호 ' + fax + ' 복사됨 — 모바일팩스에 붙여넣기', 3000);
    }
    var file;
    try { file = new File([blob], name, { type: 'application/pdf' }); }
    catch (e) { file = null; }
    if (canShareFiles(file)) {
      try {
        await navigator.share({ files: [file], title: name });
        show($('#postShare'), true);
        toast('📤 공유했습니다. 전송 후 ✅ 발송 완료를 눌러 주세요.', 3400);
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancel';
      }
    }
    downloadBlob(blob, name);
    show($('#postShare'), true);
    toast('PDF를 저장했습니다. 모바일팩스 앱에서 파일을 골라 보내세요.', 3600);
    return 'saved';
  }

  async function previewWhole() {
    var it = state.send;
    if (!it || !it.bytes) { toast('PDF를 아직 불러오지 못했습니다.'); return; }
    var blob = new Blob([it.bytes], { type: 'application/pdf' });
    setPreview(blob);
  }
  async function previewSegment(it, from, to) {
    try {
      var blob = await slicePdf(it.bytes, from, to);
      setPreview(blob);
    } catch (e) { toast('미리보기를 만들지 못했습니다.', 2600); }
  }
  function setPreview(blob) {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = URL.createObjectURL(blob);
    $('#previewFrame').src = state.previewUrl;
    $('#previewNew').href = state.previewUrl;
    show($('#previewBox'), true);
    $('#previewBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function markSent(item, mode, opts) {
    opts = opts || {};
    var it = state.send && state.send.id === item.id && state.send.name === item.name ? state.send : item;
    var r = findRec(it) || newRec(it);
    r.id = r.id || it.id || '';
    r.name = r.name || it.name || '';
    r.sentAt = new Date().toISOString();
    r.count = (r.count || 0) + 1;
    r.mode = mode || (state.split ? 'split' : 'whole');
    if (it.pages) r.pages = it.pages;
    r.sends = (r.sends || []).concat([{ at: r.sentAt, mode: r.mode }]).slice(-20);
    r.segDone = {};
    putRec(it, r);
    pushRemote(function () { return apiMark(r, it); });

    closeSheet('sheetSend');
    state.send = null;
    state.split = false;
    toast('✅ 발송 완료로 기록했습니다. 완료 · 3개월 탭에서 확인하세요.', 3200);
    setTab('done');
    render();
  }

  function undoDone(it) {
    if (!confirm('이 파일을 발송 대기로 되돌릴까요?\n발송 횟수·이력은 남고 완료 표시만 지웁니다.')) return;
    var r = it.rec;
    r.sentAt = '';
    putRec(it, r);
    pushRemote(function () { return apiUnmark(r); });
    toast('발송 대기로 되돌렸습니다.');
    render();
  }

  function refreshListQuiet() {
    if (state.demo || !state.url) return;
  }

  /* ---------------- 메모 ---------------- */
  var noteItem = null;
  function openNote(it) {
    noteItem = it;
    var r = it.rec || findRec(it) || newRec(it);
    $('#inNote').value = r.note || '';
    $('#noteSub').textContent = it.name || '';
    openSheet('sheetNote');
  }
  function saveNote() {
    if (!noteItem) return;
    var r = noteItem.rec || findRec(noteItem) || newRec(noteItem);
    r.note = $('#inNote').value.trim();
    putRec(noteItem, r);
    if (noteItem.rec) noteItem.rec = r;
    pushRemote(function () { return apiNote(r); });
    closeSheet('sheetNote');
    toast('메모를 저장했습니다.');
    render();
  }

  /* ---------------- 시트 열고 닫기 ---------------- */
  function openSheet(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function closeSheet(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('show');
    if (!document.querySelector('.sheet.show')) document.body.style.overflow = '';
  }
  function closeAllSheets() {
    $$('.sheet').forEach(function (s) { s.classList.remove('show'); });
    document.body.style.overflow = '';
  }

  /* ---------------- 설정 ---------------- */
  function openSettings() {
    $('#inAppsUrl').value = state.url || '';
    $('#inFolderName').value = state.folderName || '메리츠 가설동';
    $('#connStatus').textContent = state.url ? '저장된 주소가 있습니다. [연결 확인]으로 확인할 수 있습니다.' : '아직 연결하지 않았습니다.';
    $('#syncStatus').textContent = state.lastSync ? '마지막 동기화 ' + fmtDate(state.lastSync) + ' ' + new Date(state.lastSync).toTimeString().slice(0, 5) : '';
    openSheet('sheetSettings');
  }
  async function doPing() {
    var url = $('#inAppsUrl').value.trim();
    var folder = $('#inFolderName').value.trim() || '메리츠 가설동';
    if (!url) { $('#connStatus').textContent = 'Apps Script 웹앱 URL을 먼저 넣어 주세요.'; return; }
    $('#connStatus').textContent = '확인 중…';
    try {
      var probe = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=ping' + '&folder=' + encodeURIComponent(folder);
      var d = await jsonp(probe, 20000);
      if (!d || d.ok !== true) throw new Error((d && d.error) || '응답을 읽지 못했습니다.');
      $('#connStatus').innerHTML = '✅ 연결됨 — 폴더 <b>' + esc(d.folder) + '</b> · PDF ' + (d.files || 0) + '건' +
        (d.created ? ' <span style="color:#1d8a6a">(폴더를 새로 만들었습니다 — [저장]을 누르세요)</span>' : '');
      state.connChecked = true;
    } catch (e) {
      $('#connStatus').textContent = '❌ 연결하지 못했습니다 — ' + (e.message || '주소와 배포 설정을 확인하세요.');
      state.connChecked = false;
    }
  }
  function saveConn() {
    var url = $('#inAppsUrl').value.trim();
    var folder = $('#inFolderName').value.trim() || '메리츠 가설동';
    state.url = url;
    state.folderName = folder;
    lsSet(LS.url, url);
    lsSet(LS.folder, folder);
    closeSheet('sheetSettings');
    if (!url) { render(); return; }
    toast('저장했습니다. 폴더 목록을 불러옵니다…', 2200);
    loadFiles();
  }
  function disconnect() {
    if (!confirm('이 기기에서 드라이브 연결을 해제할까요?\n발송 이력은 이 기기에 남습니다.')) return;
    state.url = '';
    lsDel(LS.url);
    closeSheet('sheetSettings');
    render();
    toast('연결을 해제했습니다.');
  }

  /* ---------------- 가이드 ---------------- */
  async function loadGuideCode() {
    if (state.guideCode) return state.guideCode;
    try {
      var res = await fetch('meritz_apps_script.txt', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      state.guideCode = await res.text();
      $('#codePreview').textContent = state.guideCode.slice(0, 260) + '\n… (아래 [코드 복사]로 전체 복사)';
      return state.guideCode;
    } catch (e) {
      $('#codePreview').textContent = '코드를 불러오지 못했습니다. 아래 [파일 받기]를 눌러 주세요.';
      return '';
    }
  }
  var SHARE_MSG = [
    '[메리츠 가설동 · 모바일 팩스 앱]',
    'https://preceo.github.io/insurance-claim-app/meritz.html',
    '',
    '1) 링크를 열고 오른쪽 위 ❓ 를 누르면 3단계 안내가 나옵니다.',
    '2) script.google.com → 새 프로젝트 → 코드 붙여넣기 → [배포] 웹 앱 (실행: 나 / 액세스: 모든 사용자)',
    '3) 나온 주소(.../exec)를 앱 ⚙️ 에 붙여넣고 저장하면 내 드라이브에 \'메리츠 가설동\' 폴더가 자동으로 만들어집니다.',
    '',
    'PDF를 그 폴더에 올리면 목록에 뜨고, 모바일 팩스로 바로 보낼 수 있어요.',
    '보낸 파일은 90일(3개월) 뒤에 재발송 필요로 다시 올라옵니다.'
  ].join('\n');

  async function copyShareMsg() {
    var ok = await copyText(SHARE_MSG);
    toast(ok ? '팀원에게 보낼 안내 문구를 복사했습니다.' : '복사가 안 되면 ❓ 안내를 캡처해 보내 주세요.', 3200);
  }

  async function copyGuideCode() {
    var code = await loadGuideCode();
    if (!code) { toast('코드를 불러오지 못했습니다. [파일 받기]를 눌러 주세요.'); return; }
    var ok = await copyText(code);
    toast(ok ? 'Apps Script 코드를 복사했습니다. script.google.com 새 프로젝트에 붙여넣으세요.' : '복사가 안 되면 [파일 받기]로 받아 주세요.', 3600);
  }

  /* ---------------- 팩스번호 ---------------- */
  function updateFaxShow() {
    var el = $('#faxShow');
    if (!el) return;
    el.textContent = (state.fax || '').trim() || '등록 안 됨';
  }

  /* ---------------- 시작 ---------------- */
  function params() {
    try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); }
  }

  function init() {
    var p = params();
    state.demo = p.get('demo') === '1';
    if (state.demo) {
      demoSeed();
      state.files = demo.files.slice();
      state.hist = normalizeHist(demo.hist);
    } else {
      state.url = lsGet(LS.url, '');
      state.folderName = lsGet(LS.folder, '메리츠 가설동') || '메리츠 가설동';
      state.hist = loadLocalHist();
      state.lastSync = lsGet(LS.sync, '') || null;
    }
    var apps = (p.get('apps') || p.get('url') || '').trim();
    if (apps && !state.demo) { state.url = apps; lsSet(LS.url, apps); }
    var folder = (p.get('folder') || '').trim();
    if (folder && !state.demo) { state.folderName = folder; lsSet(LS.folder, folder); }

    state.fax = lsGet(LS.fax, '');

    /* 탭 */
    $$('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    $$('#doneChips .chip').forEach(function (c) {
      c.addEventListener('click', function () { state.doneFilter = c.getAttribute('data-f'); render(); });
    });

    /* 상단 */
    $('#btnRefresh').addEventListener('click', function () {
      if (!state.demo && !state.url) { openSettings(); return; }
      toast('목록을 새로고침합니다…', 1500);
      loadFiles();
    });
    $('#btnSettings').addEventListener('click', openSettings);
    $('#btnGuide').addEventListener('click', function () { openSheet('sheetGuide'); loadGuideCode(); });
    $('#btnConnectNow').addEventListener('click', function () { openSheet('sheetGuide'); loadGuideCode(); });
    $('#btnResendShow').addEventListener('click', function () {
      state.doneFilter = 'resend'; setTab('done'); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#btnDemoExit').addEventListener('click', function () {
      var u = new URL(location.href); u.searchParams.delete('demo'); location.href = u.toString();
    });

    /* 발송 준비 */
    $('#btnSendClose').addEventListener('click', function () { closeSheet('sheetSend'); state.send = null; });
    $('#btnShare').addEventListener('click', shareWhole);
    $('#btnDoneMark').addEventListener('click', function () {
      if (!state.send) { toast('파일을 먼저 불러오세요.'); return; }
      markSent(state.send, state.split ? 'split' : 'whole');
    });
    $('#btnPostDone').addEventListener('click', function () {
      if (!state.send) { closeSheet('sheetSend'); return; }
      markSent(state.send, state.split ? 'split' : 'whole');
    });
    $('#btnPostLater').addEventListener('click', function () { show($('#postShare'), false); });
    $('#chkSplit').addEventListener('change', function () {
      state.split = $('#chkSplit').checked;
      if (state.send) fillSendSheet(state.send, findRec(state.send) || newRec(state.send));
    });
    $('#btnPreview').addEventListener('click', previewWhole);
    $('#btnDownload').addEventListener('click', function () {
      var it = state.send;
      if (!it || !it.bytes) { toast('PDF를 아직 불러오지 못했습니다.'); return; }
      downloadBlob(new Blob([it.bytes], { type: 'application/pdf' }), it.name);
    });
    $('#btnFaxCopy').addEventListener('click', async function () {
      var fax = (state.fax || '').trim();
      if (!fax) { toast('아래 칸에 수신번호를 먼저 적어 주세요.'); return; }
      var ok = await copyText(fax);
      toast(ok ? '팩스번호 ' + fax + ' 복사됨' : '복사가 안 되면 직접 입력해 주세요.');
    });
    $('#inFax').addEventListener('input', function () {
      state.fax = $('#inFax').value.trim();
      lsSet(LS.fax, state.fax);
      updateFaxShow();
    });

    /* 파일 직접 선택 */
    $('#btnPick').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', function () {
      var f = $('#fileInput').files && $('#fileInput').files[0];
      if (!f) return;
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast('PDF 파일만 열 수 있습니다.'); return; }
      openSend({ name: f.name, id: '', pages: 0, manualFile: f });
      $('#fileInput').value = '';
    });

    /* 설정 */
    $('#btnPing').addEventListener('click', doPing);
    $('#btnSaveConn').addEventListener('click', saveConn);
    $('#btnDisconnect').addEventListener('click', disconnect);
    $('#btnSyncNow').addEventListener('click', function () {
      if (!state.url) { toast('먼저 드라이브를 연결해 주세요.'); return; }
      $('#syncStatus').textContent = '동기화 중…';
      loadFiles().then(function () {
        $('#syncStatus').textContent = '마지막 동기화 ' + new Date().toTimeString().slice(0, 5);
      });
    });

    /* 가이드 */
    $('#btnCopyCode').addEventListener('click', copyGuideCode);
    $('#btnCopyMsg').addEventListener('click', copyShareMsg);
    $('#btnGuideToSettings').addEventListener('click', function () { closeSheet('sheetGuide'); openSettings(); });

    /* 메모 */
    $('#btnNoteSave').addEventListener('click', saveNote);

    /* 닫기 버튼 */
    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { closeSheet(b.getAttribute('data-close')); });
    });
    $$('.sheet').forEach(function (s) {
      s.addEventListener('click', function (e) { if (e.target === s) closeSheet(s.id); });
    });

    $('#inFax').value = state.fax;
    updateFaxShow();

    var savedTab = lsGet(LS.tab, 'pending');
    state.tab = savedTab === 'done' ? 'done' : 'pending';

    render();
    if (state.demo) { render(); return; }
    if (state.url) loadFiles({ silent: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
