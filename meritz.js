/* 메리츠 가설동 · 모바일 팩스 + 3개월 재발송 관리 (v1.1.4)
   - v1.1.4: 카카오톡 등 인앱 브라우저를 감지해 상단에 안내 배너 + 안드로이드는 '🌐 크롬으로 바로 열기'
              (intent:// … package=com.android.chrome). iOS 는 ⋮ → Safari로 열기 안내. 공유가 다운로드로
              떨어질 때 토스트로도 크롬 열기를 안내.
   - v1.1.3: Google OAuth 클라이언트 ID 를 meritzok 프로젝트 전용 ID 로 교체.
   - v1.1.2: 발송 준비 시트 하단의 ✅ 발송 완료 버튼을 없애고 📤 모바일 팩스 공유 하나만 전체 폭으로.
              (메인 목록의 발송 완료·재발송은 그대로. 공유 직후 안내 줄의 발송 완료로도 기록됩니다.)
   - v1.1.1: 휴대폰(안드로이드 크롬)에서도 바로 보이는 미리보기 — pdf.js 로 각 페이지를 캔버스에 그림.
              폴드 펼친 폭에서 발송 준비 시트가 오른쪽으로 밀리지 않게 고침. 메리츠화재 팩스번호 기본값.
   - 팀원 공유용: 특정 사용자의 드라이브 ID·폴더 ID·고객명을 코드에 두지 않습니다.
   - 기본 연결: 🔵 Google 계정으로 로그인 (Google Identity Services + Drive API v3 직접 호출).
     로그인하면 내 드라이브의 '메리츠 가설동' 폴더를 찾고(없으면 생성) PDF 목록·이력 파일을 읽습니다.
   - 고급: 기존 Apps Script 웹앱 URL 방식도 ⚙️ 설정에 남겨 둡니다(하위 호환).
   - 드라이브 없이: 📄 PDF 파일 직접 선택 → 이 기기(IndexedDB)에 보관하고 3개월 관리. */
(function () {
  'use strict';

  var LS = {
    url: 'meritz_apps_url',
    folder: 'meritz_folder_name',
    hist: 'meritz_hist_v1',
    fax: 'meritz_fax',
    tab: 'meritz_tab',
    sync: 'meritz_last_sync',
    conn: 'meritz_conn'        // 'google' | 'apps' | ''
  };
  var PER_PERSON = 3;      // 가설동 1인분 = 3장
  var CYCLE_DAYS = 90;     // 3개월
  var SOON_DAYS = 7;       // 만료 임박
  var DEFAULT_FAX = '0505-048-1000';   // 메리츠화재 팩스번호 기본값
  var VERSION = '1.1.4';

  /* Google OAuth (대표님이 발급한 OAuth 2.0 클라이언트 ID) */
  var CLIENT_ID = '352064307967-9lifikohkra7mrhdmhkciosdc06vcaor.apps.googleusercontent.com';
  var SCOPE = 'https://www.googleapis.com/auth/drive';
  var DRIVE = 'https://www.googleapis.com/drive/v3';
  var UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
  var APPROVED_ORIGIN = 'https://preceo.github.io';

  /* 기기 보관(IndexedDB) */
  var IDB_NAME = 'meritz_local_pdfs';
  var IDB_STORE = 'files';

  var state = {
    url: '',
    conn: '',            // '' | 'google' | 'apps'
    folderName: '메리츠 가설동',
    driveFiles: [],      // 드라이브 PDF 목록
    localFiles: [],      // 이 기기 보관 PDF (IndexedDB)
    hist: {},
    tab: 'pending',
    doneFilter: 'all',
    demo: false,
    send: null,          // { id, name, local, localKey, pages, bytes, manualFile }
    split: false,
    expand: {},          // 완료 목록 펼침
    fax: '',
    prefetching: false,
    bytesCache: {},
    guideCode: '',
    lastSync: null,
    connChecked: false,
    /* Google 드라이브 */
    token: '',
    tokenExp: 0,
    tokenClient: null,
    folderId: '',
    histFileId: '',
    histTimer: null,
    needsLogin: false,
    localReady: false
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

  /* ---------------- 인앱 브라우저(카카오톡 등) 감지 ---------------- */
  function detectInApp() {
    var ua = navigator.userAgent || '';
    var android = /Android/i.test(ua);
    var ios = /iPhone|iPad|iPod/i.test(ua) && !android;
    var app = '';
    if (/KAKAOTALK/i.test(ua)) app = '카카오톡';
    else if (/KAKAOSTORY/i.test(ua)) app = '카카오스토리';
    else if (/NAVER\s*\(inapp/i.test(ua)) app = '네이버';
    else if (/Instagram/i.test(ua)) app = '인스타그램';
    else if (/FBAN|FBAV|FB_IAB/i.test(ua)) app = '페이스북';
    else if (/(^|[;\s])Line\//i.test(ua)) app = '라인';
    else if (/DaumApps|\bDaum\b/i.test(ua)) app = '다음';
    else if (android && /;\s*wv\)/i.test(ua)) app = '이 앱';
    return { inApp: !!app, app: app, android: android, ios: ios };
  }
  var INAPP = detectInApp();

  /* 안드로이드 크롬으로 현재 페이지를 넘기는 intent URL */
  function chromeIntentUrl() {
    return 'intent://' + location.host + location.pathname + location.search +
      '#Intent;scheme=https;package=com.android.chrome;end';
  }

  function setupInAppBanner() {
    var wrap = $('#inappBanner');
    if (!wrap || !INAPP.inApp) return;
    var title = $('#inappTitle'), sub = $('#inappSub'), btn = $('#btnOpenChrome');
    if (title) title.textContent = INAPP.app + ' 안에서는 모바일팩스 공유와 Google 로그인이 제한될 수 있습니다';
    if (INAPP.android) {
      if (sub) sub.textContent = '크롬으로 열면 공유와 로그인이 그대로 됩니다.';
      if (btn) {
        var href = chromeIntentUrl();
        btn.setAttribute('href', href);
        btn.classList.remove('hidden');
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          try { location.href = href; } catch (err) { }
          setTimeout(function () {
            if (document.visibilityState === 'visible') {
              toast('크롬이 바로 안 열리면 오른쪽 위 ⋮ → "다른 앱으로 열기"를 눌러 주세요.', 4200);
            }
          }, 1800);
        });
      }
    } else if (INAPP.ios) {
      if (sub) sub.textContent = '오른쪽 아래 ⋮ → Safari로 열기 를 눌러 주세요.';
      if (btn) btn.classList.add('hidden');
    } else if (sub) {
      sub.textContent = '휴대폰 크롬에서 열면 공유와 로그인이 그대로 됩니다.';
    }
    wrap.classList.remove('hidden');
  }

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

  /* ---------------- 기기 보관 (IndexedDB: meritz_local_pdfs) ---------------- */
  var idbPromise = null;
  function idbOpen() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('이 브라우저는 기기 보관을 지원하지 않습니다.')); return; }
      var req;
      try { req = indexedDB.open(IDB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'key' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('기기 보관 저장소를 열지 못했습니다.')); };
    });
    return idbPromise;
  }
  function idbAll() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readonly');
        var req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbPut(rec) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(rec);
        tx.oncomplete = function () { resolve(rec); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }
  function idbDel(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  async function reloadLocal() {
    try {
      var rows = await idbAll();
      rows.sort(function (a, b) { return new Date(b.addedAt || 0) - new Date(a.addedAt || 0); });
      state.localFiles = rows;
    } catch (e) {
      state.localFiles = [];
      if (e && e.message) toast('기기 보관 목록을 읽지 못했습니다 — ' + e.message, 3200);
    }
    state.localReady = true;
    return state.localFiles;
  }
  function localItems() {
    return (state.localFiles || []).map(function (r) {
      return {
        id: r.key, localKey: r.key, name: r.name, pages: Number(r.pages) || 0,
        size: Number(r.size) || 0, local: true, addedAt: r.addedAt || '',
        updatedText: r.addedAt ? '보관 ' + fmtShort(r.addedAt) : ''
      };
    });
  }
  function allFiles() {
    var locals = state.demo ? [] : localItems();   // 데모는 샘플만
    return (state.driveFiles || []).concat(locals);
  }

  async function addLocalPdf(file) {
    var buf = new Uint8Array(await file.arrayBuffer());
    var pages = 0;
    try { pages = await pageCount(buf); } catch (e) { pages = 0; }
    var key = 'loc:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var rec = {
      key: key,
      name: file.name || '가설동.pdf',
      pages: pages,
      size: file.size || buf.length,
      addedAt: new Date().toISOString(),
      blob: new Blob([buf], { type: 'application/pdf' })
    };
    await idbPut(rec);
    await reloadLocal();
    setTab('pending');
    render();
    toast('📱 이 기기에 보관했습니다' + (pages ? ' · ' + pagesLabel(pages) : '') + ' — 목록에서 보내기를 누르세요.', 3400);
    return key;
  }

  async function deleteLocal(item) {
    var key = item.localKey || item.id;
    if (!confirm('이 기기에서 삭제할까요?\n\n' + (item.name || '') + '\n발송 기록도 함께 지웁니다. 드라이브 원본은 그대로입니다.')) return;
    try { await idbDel(key); } catch (e) { }
    Object.keys(state.hist).forEach(function (k) {
      var r = state.hist[k];
      if (!r) return;
      if ((r.id && r.id === key) || (!r.id && item.name && r.name === item.name)) delete state.hist[k];
    });
    persist();
    pushRemote();
    await reloadLocal();
    render();
    toast('기기에서 삭제했습니다.');
  }

  /* ---------------- Google 로그인 (GIS) + Drive REST API ---------------- */
  function gisReady() {
    return !!(window.google && window.google.accounts && window.google.accounts.oauth2);
  }
  function waitGis(timeoutMs) {
    if (gisReady()) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var started = Date.now();
      var t = setInterval(function () {
        if (gisReady()) { clearInterval(t); resolve(); }
        else if (Date.now() - started > (timeoutMs || 12000)) {
          clearInterval(t);
          reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'));
        }
      }, 180);
    });
  }
  function tokenClient() {
    if (state.tokenClient) return state.tokenClient;
    state.tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      ux_mode: 'popup',
      callback: function () { },
      error_callback: function () { }
    });
    return state.tokenClient;
  }
  async function requestToken(prompt) {
    await waitGis();
    var client = tokenClient();
    return new Promise(function (resolve, reject) {
      var asked = false;
      client.callback = function (resp) {
        asked = true;
        if (resp && resp.access_token) {
          state.token = resp.access_token;
          state.tokenExp = Date.now() + (Math.max(60, (Number(resp.expires_in) || 3600) - 60) * 1000);
          resolve(resp);
        } else {
          reject(new Error((resp && (resp.error_description || resp.error)) || '로그인하지 못했습니다.'));
        }
      };
      client.error_callback = function (err) {
        asked = true;
        reject(new Error((err && (err.message || err.type)) || '로그인을 취소했습니다.'));
      };
      try {
        client.requestAccessToken({ prompt: prompt || '' });
      } catch (e) {
        reject(e);
      }
    });
  }
  function originHint() {
    try {
      if (location.origin && location.origin !== APPROVED_ORIGIN) {
        return ' — 지금 주소(' + location.origin + ')는 Google Console 승인 JS 원본이 아닙니다.';
      }
    } catch (e) { }
    return '';
  }
  function googleConnected() { return state.conn === 'google' && !!state.token; }

  async function ensureToken() {
    if (state.token && (!state.tokenExp || Date.now() < state.tokenExp)) return state.token;
    var res = await requestToken('');   // 조용히 갱신 시도
    return res.access_token;
  }

  async function driveFetch(url, opts, retried) {
    opts = opts || {};
    try {
      await ensureToken();
    } catch (e) {
      state.needsLogin = true;
      render();
      throw new Error((e && e.message) || '드라이브 로그인이 필요합니다.');
    }
    var headers = {};
    Object.keys(opts.headers || {}).forEach(function (k) { headers[k] = opts.headers[k]; });
    headers.Authorization = 'Bearer ' + state.token;
    var res = await fetch(url, { method: opts.method || 'GET', headers: headers, body: opts.body, cache: 'no-store' });
    if (res.status === 401) {
      state.token = '';
      if (!retried) {
        try {
          await requestToken('');
          return driveFetch(url, opts, true);
        } catch (e) { }
      }
      state.needsLogin = true;
      render();
      throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
    }
    if (!res.ok) {
      var detail = '';
      try {
        var j = await res.json();
        detail = (j && j.error && j.error.message) || '';
      } catch (e) { }
      if (res.status === 403 && /has not been used|accessNotConfigured|disabled/i.test(detail)) {
        detail = 'Google Drive API가 꺼져 있습니다. Cloud Console에서 Drive API를 사용 설정해 주세요.';
      }
      if (res.status === 403 && /insufficient|scope/i.test(detail)) {
        detail = '드라이브 권한이 부족합니다. 다시 로그인해 주세요.';
      }
      throw new Error(detail || ('드라이브 오류 ' + res.status));
    }
    return res;
  }

  function escQ(s) { return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
  async function driveFindFolder(name) {
    var q = "name = '" + escQ(name) + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and 'root' in parents";
    var res = await driveFetch(DRIVE + '/files?q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('files(id,name)') + '&pageSize=10&spaces=drive');
    var d = await res.json();
    return (d.files && d.files[0]) || null;
  }
  async function driveEnsureFolder() {
    if (state.folderId) return state.folderId;
    var f = await driveFindFolder(state.folderName);
    if (!f) {
      var res = await driveFetch(DRIVE + '/files?fields=' + encodeURIComponent('id,name'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: state.folderName, mimeType: 'application/vnd.google-apps.folder' })
      });
      f = await res.json();
      toast('내 드라이브에 ‘' + state.folderName + '’ 폴더를 만들었습니다.', 3200);
    }
    state.folderId = f.id;
    return f.id;
  }
  async function driveListFiles(folderId) {
    var out = [], pageToken = '', guard = 0;
    do {
      var q = "'" + escQ(folderId) + "' in parents and mimeType = 'application/pdf' and trashed = false";
      var url = DRIVE + '/files?q=' + encodeURIComponent(q) +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name,size,modifiedTime)') +
        '&orderBy=' + encodeURIComponent('modifiedTime desc') + '&pageSize=200&spaces=drive' +
        (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      var res = await driveFetch(url);
      var d = await res.json();
      (d.files || []).forEach(function (f) {
        out.push({
          id: f.id, name: f.name, pages: 0,
          size: Number(f.size) || 0, updated: f.modifiedTime || '',
          updatedText: f.modifiedTime ? fmtShort(f.modifiedTime) : ''
        });
      });
      pageToken = d.nextPageToken || '';
    } while (pageToken && ++guard < 5);
    return out;
  }
  async function driveFindHistFile(folderId) {
    var q = "name = '_meritz_history.json' and '" + escQ(folderId) + "' in parents and trashed = false";
    var res = await driveFetch(DRIVE + '/files?q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('files(id,name,modifiedTime)') + '&pageSize=5');
    var d = await res.json();
    return (d.files && d.files[0]) || null;
  }
  async function driveReadHist(folderId) {
    var f = await driveFindHistFile(folderId);
    if (!f) return;
    state.histFileId = f.id;
    try {
      var res = await driveFetch(DRIVE + '/files/' + encodeURIComponent(f.id) + '?alt=media');
      var data = await res.json();
      var recs = (data && data.records) ? data.records : (data && typeof data === 'object' ? data : {});
      mergeHistInto(recs);
      persist();
    } catch (e) { /* 이력 파일이 비었거나 깨졌으면 이 기기 기록을 그대로 씁니다 */ }
  }
  function mergeHistInto(remoteRecords) {
    var remote = normalizeHist(remoteRecords || {});
    Object.keys(remote).forEach(function (k) {
      var r = remote[k];
      state.hist[k] = state.hist[k] ? mergeRec(state.hist[k], r) : cloneRec(r, k);
    });
    state.hist = normalizeHist(state.hist);
  }
  async function driveWriteHist() {
    if (state.conn !== 'google' || !state.folderId || !state.token) return;
    var body = JSON.stringify({ v: 1, updated: new Date().toISOString(), records: state.hist }, null, 0);
    if (!state.histFileId) {
      var f = await driveFindHistFile(state.folderId);
      if (f) state.histFileId = f.id;
    }
    if (state.histFileId) {
      await driveFetch(UPLOAD + '/files/' + encodeURIComponent(state.histFileId) + '?uploadType=media', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: body
      });
    } else {
      var fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify({
        name: '_meritz_history.json', parents: [state.folderId], mimeType: 'application/json'
      })], { type: 'application/json' }));
      fd.append('file', new Blob([body], { type: 'application/json' }));
      var res = await driveFetch(UPLOAD + '/files?uploadType=multipart&fields=' + encodeURIComponent('id'), {
        method: 'POST', body: fd
      });
      var j = await res.json();
      state.histFileId = j.id;
    }
  }
  function scheduleHistPush() {
    if (state.conn !== 'google' || !state.folderId) return;
    clearTimeout(state.histTimer);
    state.histTimer = setTimeout(function () {
      driveWriteHist().catch(function () {
        toast('드라이브 이력 저장 실패 — 이 기기에만 기록했습니다.', 3200);
      });
    }, 900);
  }

  async function driveLoad(opts) {
    opts = opts || {};
    try {
      await ensureToken();
      var fid = await driveEnsureFolder();
      var files = await driveListFiles(fid);
      state.driveFiles = files;
      await driveReadHist(fid);
      state.needsLogin = false;
      state.lastSync = new Date().toISOString();
      lsSet(LS.sync, state.lastSync);
      render();
      prefetchPages();
    } catch (e) {
      state.driveFiles = state.driveFiles || [];
      render();
      if (!opts.silent) toast('드라이브 목록을 불러오지 못했습니다 — ' + (e.message || '연결 실패'), 3600);
    }
  }

  async function googleLogin(opts) {
    opts = opts || {};
    clearTimeout(state.histTimer);
    var btn = $('#btnGoogleTop');
    if (btn) { btn.disabled = true; btn.textContent = '🔵 로그인 중…'; }
    try {
      await requestToken(opts.prompt || '');
      state.conn = 'google';
      lsSet(LS.conn, 'google');
      state.needsLogin = false;
      state.folderId = '';
      state.histFileId = '';
      closeAllSheets();
      render();
      toast('🔵 구글 드라이브에 연결했습니다.', 2200);
      await driveLoad();
    } catch (e) {
      var m = (e && e.message) || '로그인하지 못했습니다.';
      toast('Google 로그인을 마치지 못했습니다 — ' + m + originHint(), 4800);
      state.needsLogin = /만료|expired|invalid_grant|401/i.test(m);
      render();
    } finally {
      setLoginButton();
    }
  }

  function googleLogout(ask) {
    if (ask && !confirm('이 기기에서 구글 드라이브 연결을 해제할까요?\n발송 이력은 이 기기에 남습니다.')) return;
    try {
      if (state.token && window.google && window.google.accounts && window.google.accounts.oauth2 && window.google.accounts.oauth2.revoke) {
        window.google.accounts.oauth2.revoke(state.token, function () { });
      }
    } catch (e) { }
    state.token = '';
    state.tokenExp = 0;
    state.folderId = '';
    state.histFileId = '';
    state.driveFiles = [];
    state.needsLogin = false;
    state.conn = state.url ? 'apps' : '';
    if (state.conn === 'apps') lsSet(LS.conn, 'apps'); else lsDel(LS.conn);
    render();
    toast('드라이브 연결을 해제했습니다.');
  }

  function setLoginButton() {
    var label = state.needsLogin ? '🔵 다시 로그인 (드라이브 연결)' : '🔵 Google 계정으로 로그인 (드라이브 연결)';
    ['#btnGoogleTop', '#btnGoogleLogin'].forEach(function (sel) {
      var b = $(sel);
      if (!b) return;
      b.disabled = false;
      b.textContent = label;
    });
    var sub = $('#loginSub');
    if (sub) {
      sub.innerHTML = state.needsLogin
        ? '⚠️ 로그인이 만료되었습니다. 아래 버튼을 한 번 더 눌러 주세요. (보안을 위해 1시간마다 만료됩니다)'
        : 'Google 계정으로 로그인하면 내 드라이브의 <b>' + esc(state.folderName) + '</b> 폴더 PDF가 자동으로 뜹니다. 한 번만 하면 됩니다.';
    }
    var badge = $('#loginBadge');
    if (badge) badge.textContent = state.needsLogin ? '다시 로그인' : '1회만';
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
    if (state.demo) return;
    if (state.conn === 'google') { scheduleHistPush(); return; }
    if (!state.url || typeof fn !== 'function') return;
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
    if (item.local || item.localKey) {
      return idbGet(item.localKey || item.id).then(function (rec) {
        if (!rec || !rec.blob) throw new Error('기기에 보관된 PDF를 찾지 못했습니다.');
        return rec.blob.arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
      });
    }
    if (state.demo) return demoBytes(item.id);
    if (state.conn === 'google') {
      if (state.bytesCache[item.id]) return Promise.resolve(state.bytesCache[item.id]);
      return driveFetch(DRIVE + '/files/' + encodeURIComponent(item.id) + '?alt=media').then(function (res) {
        return res.arrayBuffer();
      }).then(function (ab) {
        var bytes = new Uint8Array(ab);
        state.bytesCache[item.id] = bytes;
        var keys = Object.keys(state.bytesCache);
        if (keys.length > 4) delete state.bytesCache[keys[0]];
        return bytes;
      });
    }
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
    var logged = googleConnected();
    var appsOn = state.conn === 'apps' && !!state.url;

    $('#cntPending').textContent = pending.length;
    $('#cntDone').textContent = done.length;
    $('#pendingBadge').textContent = pending.length + '건';
    $('#doneBadge').textContent = done.length + '건';
    $('#chipResend').textContent = needs.length;

    show($('#loginCard'), loginCardVisible());
    show($('#demoBanner'), state.demo);
    show($('#resendBanner'), needs.length > 0);
    $('#resendCount').textContent = needs.length;
    setLoginButton();

    var hint = $('#pendingHint');
    var pendingHint;
    if (state.demo) {
      pendingHint = '데모 모드입니다. <b>보내기</b>를 누르면 실제 PDF가 만들어져 공유/저장까지 확인할 수 있습니다.';
    } else if (logged) {
      pendingHint = '<b>' + esc(state.folderName) + '</b> 폴더를 보고 있습니다. 새 PDF를 올린 뒤 <b>🔄</b> 를 누르면 목록이 갱신됩니다.';
    } else if (appsOn) {
      pendingHint = '<b>' + esc(state.folderName) + '</b> 폴더를 보고 있습니다. 새 PDF를 올린 뒤 <b>🔄</b> 를 누르면 목록이 갱신됩니다.';
    } else {
      pendingHint = '드라이브 없이도 <b>📄 PDF 파일 직접 선택</b>으로 고른 PDF가 이 기기에 보관되어 3개월 관리됩니다.';
    }
    hint.innerHTML = pendingHint;

    renderPending(pending);
    renderDone(done);
    setTab(state.tab, true);
  }

  function loginCardVisible() {
    if (state.demo) return false;
    if (googleConnected() || (state.conn === 'apps' && state.url)) return false;
    return state.tab === 'pending' || state.needsLogin;
  }

  function pendingItems() {
    var out = [];
    allFiles().forEach(function (f) {
      var r = findRec(f);
      if (!isDone(r)) {
        out.push({
          id: f.id, name: f.name, pages: (r && r.pages) || f.pages || 0,
          updatedText: f.updatedText, local: !!f.local, localKey: f.localKey, rec: r
        });
      }
    });
    return out;
  }

  function doneItems() {
    var byName = {}, byId = {};
    allFiles().forEach(function (f) {
      if (f.name) byName[f.name] = f;
      if (f.id) byId[f.id] = f;
    });
    var out = [];
    Object.keys(state.hist).forEach(function (k) {
      var r = state.hist[k];
      if (!isDone(r)) return;
      var f = (r.id && byId[r.id]) || byName[r.name] || null;
      out.push({
        key: k,
        id: r.id || (f && f.id) || '',
        name: r.name || (f && f.name) || '(이름 없음)',
        pages: r.pages || (f && f.pages) || 0,
        updatedText: f && f.updatedText,
        local: !!(f && f.local),
        localKey: (f && f.localKey) || (String(r.id || '').indexOf('loc:') === 0 ? r.id : ''),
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

  function localBadge(it) {
    return it && it.local ? '<span class="pg local">📱 기기 보관</span>' : '';
  }
  function delBtn(it) {
    return it && it.local ? '<button type="button" class="delbtn" data-act="del" title="기기에서 삭제">🗑</button>' : '';
  }

  function renderPending(items) {
    var box = $('#pendingList');
    box.innerHTML = '';
    if (!items.length) {
      var msg = state.demo ? '데모 대기 파일이 없습니다.'
        : (!googleConnected() && !(state.conn === 'apps' && state.url)
          ? '아직 발송 대기 PDF가 없습니다.<br><span>위의 <b>Google 로그인</b>으로 드라이브 목록을 불러오거나, 아래 <b>📄 PDF 파일 직접 선택</b>으로 이 기기에 보관하세요.</span>'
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
        '<div class="mt">' + localBadge(it) + pagesBadge(it.pages) + (it.updatedText ? '<span>' + esc(it.updatedText) + '</span>' : '') +
        (it.rec && it.rec.note ? '<span>📝 ' + esc(it.rec.note) + '</span>' : '') + delBtn(it) + '</div>' +
        '</div>' +
        '<div class="acts">' +
        '<button type="button" class="btn primary" data-act="send">📤 보내기</button>' +
        '<button type="button" class="btn ghost" data-act="mark">✅ 발송 완료</button>' +
        '</div>';
      el.querySelector('[data-act="send"]').addEventListener('click', function () { openSend(it); });
      el.querySelector('[data-act="mark"]').addEventListener('click', function () {
        markSent(it, 'whole', { silentSheet: true });
      });
      var del = el.querySelector('[data-act="del"]');
      if (del) del.addEventListener('click', function () { deleteLocal(it); });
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
        localBadge(it) +
        pagesBadge(it.pages) +
        '<span>발송 ' + esc(fmtShort(r.sentAt)) + (it.dd ? ' · ' + it.dd.days + '일 경과' : '') + ' · ' + (r.count || 1) + '회</span>' +
        delBtn(it) +
        '</div>' + noteLine +
        '</div>' +
        '<div class="acts">' +
        '<button type="button" class="btn primary" data-act="resend">📤 재발송</button>' +
        '<button type="button" class="btn ghost" data-act="more">⋯</button>' +
        '</div>';
      el.querySelector('[data-act="resend"]').addEventListener('click', function () { openSend(it); });
      el.querySelector('[data-act="more"]').addEventListener('click', function () { toggleMore(it); });
      var del0 = el.querySelector('[data-act="del"]');
      if (del0) del0.addEventListener('click', function () { deleteLocal(it); });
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
          '<div style="font-size:12px;font-weight:800;color:#40536c;margin-bottom:6px">발송 이력 ' + (r.count || 1) + '회' + (it.local ? ' · 📱 기기 보관' : '') + '</div>' + hist +
          '<div class="row" style="margin-top:9px">' +
          '<button type="button" class="btn line sm" data-act="note" style="flex:1">📝 메모</button>' +
          '<button type="button" class="btn ghost sm" data-act="undo" style="flex:1">↩ 발송 대기로</button>' +
          '</div>' +
          (it.local ? '<div class="row" style="margin-top:6px"><button type="button" class="btn line sm" data-act="del2" style="flex:1;color:#a8142c">🗑 기기에서 삭제</button></div>' : '');
        ex.querySelector('[data-act="note"]').addEventListener('click', function () { openNote(it); });
        ex.querySelector('[data-act="undo"]').addEventListener('click', function () { undoDone(it); });
        var del2 = ex.querySelector('[data-act="del2"]');
        if (del2) del2.addEventListener('click', function () { deleteLocal(it); });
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
    show($('#loginCard'), loginCardVisible());
    if (!skipSave) lsSet(LS.tab, state.tab);
  }

  /* ---------------- 목록 불러오기 ---------------- */
  async function loadFiles(opts) {
    opts = opts || {};
    if (state.demo) {
      if (!demo.files) demoSeed();
      state.driveFiles = demo.files.slice();
      state.hist = normalizeHist(Object.assign({}, demo.hist, state.hist));
      render();
      return;
    }
    await reloadLocal();
    if (state.conn === 'google') { await driveLoad(opts); return; }
    if (state.conn !== 'apps' || !state.url) { state.driveFiles = []; render(); return; }
    try {
      var d = await apiList();
      var files = d.files || [];
      files.forEach(function (f) { delete f.hist; });
      state.driveFiles = files;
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
    if (!googleConnected() && !(state.conn === 'apps' && state.url)) return;
    var targets = allFiles().filter(function (f) { return !f.local && !(Number(f.pages) > 0) && (!f.size || f.size < 2500000); }).slice(0, 4);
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
      local: !!item.local || String(item.id || '').indexOf('loc:') === 0,
      localKey: item.localKey || (String(item.id || '').indexOf('loc:') === 0 ? item.id : ''),
      rec: item.rec || findRec(item) || null
    };
    state.send = it;
    state.split = false;
    show($('#postShare'), false);
    previewCleanup();
    show($('#previewBox'), false);
    openSheet('sheetSend');
    $('#sendName').textContent = it.name;
    $('#sendMeta').textContent = (it.local ? '📱 기기 보관' : it.manualFile ? '이 기기에서 고른 파일' : (state.demo ? '데모 파일' : state.folderName + ' 폴더')) + ' · 불러오는 중…';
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
    var msg = 'PDF를 저장했습니다. 모바일팩스 앱에서 파일을 골라 보내세요.';
    if (INAPP.inApp && INAPP.android) {
      msg += '\n' + INAPP.app + ' 안에서는 공유가 안 돼요. 상단 [크롬으로 열기]를 눌러 주세요.';
    } else if (INAPP.inApp) {
      msg += '\n' + INAPP.app + ' 안에서는 공유가 안 돼요. ⋮ → Safari로 열어 주세요.';
    }
    toast(msg, INAPP.inApp ? 4600 : 3600);
    return 'saved';
  }

  async function previewWhole() {
    var it = state.send;
    if (!it || !it.bytes) { toast('PDF를 아직 불러오지 못했습니다.'); return; }
    var blob = new Blob([it.bytes], { type: 'application/pdf' });
    setPreview(blob, (it.pages ? '전체 ' + it.pages + '쪽' : '전체'));
  }
  async function previewSegment(it, from, to) {
    try {
      var blob = await slicePdf(it.bytes, from, to);
      setPreview(blob, '1인분 · ' + (from + 1) + '–' + to + '쪽');
    } catch (e) { toast('미리보기를 만들지 못했습니다.', 2600); }
  }

  /* ---------------- 미리보기 (pdf.js → canvas) ----------------
     안드로이드 크롬은 iframe 의 PDF 를 그려 주지 않고 [열기] 버튼만 보여 줍니다.
     그래서 pdf.js 로 페이지를 캔버스에 직접 그리고, 한 영역 안에서 위아래로 스크롤해 봅니다. */
  var PV = { doc: null, token: 0, canvases: [], cur: 1, raf: 0 };

  function pdfjsReady() { return !!(window.pdfjsLib && window.pdfjsLib.getDocument); }

  function previewCleanup() {
    PV.token++;
    if (PV.doc) { try { PV.doc.destroy(); } catch (e) { } PV.doc = null; }
    PV.canvases = [];
    PV.cur = 1;
    if (state.previewUrl) { try { URL.revokeObjectURL(state.previewUrl); } catch (e) { } state.previewUrl = null; }
    var pagesEl = $('#previewPages');
    if (pagesEl) { pagesEl.innerHTML = ''; pagesEl.style.minHeight = ''; }
  }

  async function setPreview(blob, label) {
    var box = $('#previewBox');
    previewCleanup();
    show(box, true);
    state.previewUrl = URL.createObjectURL(blob);
    $('#previewNew').href = state.previewUrl;
    $('#pvPageLabel').textContent = '불러오는 중…';
    $('#pvNote').textContent = label || '손가락으로 넘겨 전체 페이지를 볼 수 있습니다.';
    $('#pvPrev').disabled = true;
    $('#pvNext').disabled = true;
    try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
    if (!pdfjsReady()) { previewFallback(); return; }

    var token = PV.token;
    try {
      var ab = await blob.arrayBuffer();
      var doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(ab) }).promise;
      if (token !== PV.token) { try { doc.destroy(); } catch (e) { } return; }
      PV.doc = doc;
      var pagesEl = $('#previewPages');
      var scrollEl = $('#previewScroll');
      var avail = Math.max(220, Math.floor((scrollEl.clientWidth || 340) - 16));
      var widthPx = Math.min(avail, 620);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var canvasPx = Math.min(widthPx * dpr, 1240);   // 큰 화면에서도 메모리를 넘기지 않게
      for (var i = 1; i <= doc.numPages; i++) {
        var page = await doc.getPage(i);
        if (token !== PV.token) return;
        var base = page.getViewport({ scale: 1 });
        var view = page.getViewport({ scale: canvasPx / base.width });
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(view.width));
        canvas.height = Math.max(1, Math.round(view.height));
        canvas.style.maxWidth = widthPx + 'px';
        canvas.setAttribute('data-page', String(i));
        pagesEl.appendChild(canvas);
        PV.canvases.push(canvas);
        $('#pvPageLabel').textContent = i + ' / ' + doc.numPages + ' 그리는 중…';
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      if (token !== PV.token) return;
      updatePreviewNav();
    } catch (e) {
      if (token !== PV.token) return;
      previewFallback();
    }
  }

  /* pdf.js 를 못 쓰는 예전 브라우저 → 기존처럼 iframe 으로 (보이면 보이는 대로) */
  function previewFallback() {
    var pagesEl = $('#previewPages');
    pagesEl.innerHTML = '';
    var fr = document.createElement('iframe');
    fr.id = 'previewFrame';
    fr.title = 'PDF 미리보기';
    fr.src = state.previewUrl;
    fr.style.cssText = 'width:100%;height:100%;border:0;background:#fff';
    pagesEl.appendChild(fr);
    pagesEl.style.minHeight = '420px';
    $('#pvPageLabel').textContent = 'PDF 미리보기';
    $('#pvNote').textContent = '이 기기에서 바로 그리지 못해 기본 뷰어로 엽니다. 안 보이면 ‘새 창’을 눌러 주세요.';
    $('#pvPrev').disabled = true;
    $('#pvNext').disabled = true;
  }

  function canvasTop(c) {
    var scrollEl = $('#previewScroll');
    if (!scrollEl) return 0;
    return c.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop;
  }

  function previewCurrentPage() {
    var scrollEl = $('#previewScroll');
    if (!scrollEl || !PV.canvases.length) return 1;
    var mid = scrollEl.scrollTop + scrollEl.clientHeight / 2;
    var best = 1;
    for (var i = 0; i < PV.canvases.length; i++) {
      if (canvasTop(PV.canvases[i]) <= mid) best = i + 1; else break;
    }
    return best;
  }

  function updatePreviewNav() {
    var n = PV.canvases.length;
    if (!n) return;
    PV.cur = previewCurrentPage();
    $('#pvPageLabel').textContent = PV.cur + ' / ' + n;
    $('#pvPrev').disabled = PV.cur <= 1;
    $('#pvNext').disabled = PV.cur >= n;
  }

  function previewScrollToPage(n) {
    var c = PV.canvases[n - 1];
    var scrollEl = $('#previewScroll');
    if (!c || !scrollEl) return;
    scrollEl.scrollTo({ top: Math.max(0, canvasTop(c) - 8), behavior: 'smooth' });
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
    if (id === 'sheetSend') { try { previewCleanup(); } catch (e) { } }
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
    updateGoogleCard();
    openSheet('sheetSettings');
  }

  function updateGoogleCard() {
    var on = googleConnected();
    var st = $('#gStatus');
    if (st) {
      if (on) {
        st.innerHTML = '✅ 연결됨 — <b>' + esc(state.folderName) + '</b> 폴더 · PDF ' + (state.driveFiles || []).length + '건' +
          (state.lastSync ? ' <span style="color:#93a1b4">· ' + new Date(state.lastSync).toTimeString().slice(0, 5) + ' 동기화</span>' : '');
      } else if (state.needsLogin) {
        st.innerHTML = '⚠️ 로그인이 만료되었습니다. 아래 버튼을 눌러 다시 연결해 주세요.';
      } else {
        st.innerHTML = '아직 로그인하지 않았습니다.';
      }
    }
    show($('#btnGoogleLogin'), !on);
    show($('#gActions'), on);
    show($('#btnDisconnect'), state.conn === 'apps' && !!state.url);
    var link = $('#gFolderLink');
    if (link) {
      show(link, on && !!state.folderId);
      if (on && state.folderId) link.href = 'https://drive.google.com/drive/folders/' + state.folderId;
    }
    setLoginButton();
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
    var folderChanged = folder !== state.folderName;
    state.url = url;
    state.folderName = folder;
    lsSet(LS.url, url);
    lsSet(LS.folder, folder);
    if (folderChanged) { state.folderId = ''; state.histFileId = ''; }
    if (url) { state.conn = 'apps'; lsSet(LS.conn, 'apps'); }
    closeSheet('sheetSettings');
    if (!url) { render(); if (folderChanged && googleConnected()) driveLoad(); return; }
    toast('저장했습니다. 폴더 목록을 불러옵니다…', 2200);
    loadFiles();
  }
  function disconnect() {
    if (!confirm('이 기기에서 Apps Script 연결을 해제할까요?\n발송 이력은 이 기기에 남습니다.')) return;
    state.url = '';
    lsDel(LS.url);
    if (state.conn === 'apps') { state.conn = ''; lsDel(LS.conn); }
    state.driveFiles = [];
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
      var prev = $('#codePreview');
      if (prev) prev.textContent = state.guideCode.slice(0, 260) + '\n… (아래 [코드 복사]로 전체 복사)';
      return state.guideCode;
    } catch (e) {
      var p = $('#codePreview');
      if (p) p.textContent = '코드를 불러오지 못했습니다. 아래 [파일 받기]를 눌러 주세요.';
      return '';
    }
  }
  var SHARE_MSG = [
    '[메리츠 가설동 · 모바일 팩스 앱]',
    'https://preceo.github.io/insurance-claim-app/meritz.html',
    '',
    '3단계면 끝납니다.',
    '1) 위 링크를 엽니다.',
    '2) 화면의 [🔵 Google 계정으로 로그인 (드라이브 연결)] → 드라이브 허용 (딱 한 번)',
    '3) 내 드라이브에 생긴 \'메리츠 가설동\' 폴더에 PDF를 올리고 앱에서 🔄 를 누릅니다.',
    '',
    'PDF에서 [보내기] → [📤 모바일 팩스 공유] → 모바일팩스로 전송 → [✅ 발송 완료] 순서입니다.',
    '보낸 파일은 90일(3개월) 뒤에 자동으로 재발송 목록에 올라옵니다.',
    '드라이브를 안 쓰려면 [📄 PDF 파일 직접 선택]으로 고른 PDF가 이 기기에 보관됩니다(📱 기기 보관).'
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

  async function trySilentLogin() {
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      state.needsLogin = true;
      render();
      return;
    }
    try {
      await requestToken('');
      state.needsLogin = false;
      render();
      await driveLoad({ silent: true });
    } catch (e) {
      state.needsLogin = true;
      render();
    }
  }

  function init() {
    setupInAppBanner();
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; } catch (e) { }
    }
    var p = params();
    state.demo = p.get('demo') === '1';
    state.conn = state.demo ? '' : (lsGet(LS.conn, '') || '');
    state.url = state.demo ? '' : lsGet(LS.url, '');
    if (state.url && !state.conn) state.conn = 'apps';
    state.folderName = lsGet(LS.folder, '메리츠 가설동') || '메리츠 가설동';
    state.hist = loadLocalHist();
    state.lastSync = lsGet(LS.sync, '') || null;
    if (state.demo) {
      demoSeed();
      state.driveFiles = demo.files.slice();
      state.hist = normalizeHist(demo.hist);
    }
    var apps = (p.get('apps') || p.get('url') || '').trim();
    if (apps && !state.demo) { state.url = apps; state.conn = 'apps'; lsSet(LS.url, apps); lsSet(LS.conn, 'apps'); }
    var folder = (p.get('folder') || '').trim();
    if (folder && !state.demo) { state.folderName = folder; lsSet(LS.folder, folder); }

    state.fax = (lsGet(LS.fax, '') || '').trim() || DEFAULT_FAX;   // 저장한 번호가 없으면 메리츠화재 기본값

    function on(sel, ev, fn) { var el = $(sel); if (el) el.addEventListener(ev, fn); }

    /* 탭 */
    $$('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    $$('#doneChips .chip').forEach(function (c) {
      c.addEventListener('click', function () { state.doneFilter = c.getAttribute('data-f'); render(); });
    });

    /* 구글 로그인 */
    on('#btnGoogleTop', 'click', function () { googleLogin(); });
    on('#btnGoogleLogin', 'click', function () { googleLogin(); });
    on('#btnGSync', 'click', function () {
      if (!googleConnected()) { toast('먼저 Google 계정으로 로그인해 주세요.'); return; }
      toast('드라이브에서 목록을 불러옵니다…', 1600);
      driveLoad();
    });
    on('#btnGOut', 'click', function () { googleLogout(true); });
    on('#btnDemoStart', 'click', function () {
      var u = new URL(location.href); u.searchParams.set('demo', '1'); location.href = u.toString();
    });

    /* 상단 */
    $('#btnRefresh').addEventListener('click', function () {
      if (state.demo) { loadFiles(); return; }
      if (googleConnected()) { toast('드라이브에서 목록을 새로고침합니다…', 1500); driveLoad(); return; }
      if (state.conn === 'apps' && state.url) { toast('목록을 새로고침합니다…', 1500); loadFiles(); return; }
      openSettings();
    });
    $('#btnSettings').addEventListener('click', openSettings);
    $('#btnGuide').addEventListener('click', function () { openSheet('sheetGuide'); });
    on('#btnConnectNow', 'click', function () { openSheet('sheetGuide'); });
    $('#btnResendShow').addEventListener('click', function () {
      state.doneFilter = 'resend'; setTab('done'); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#btnDemoExit').addEventListener('click', function () {
      var u = new URL(location.href); u.searchParams.delete('demo'); location.href = u.toString();
    });

    /* 발송 준비 */
    $('#btnSendClose').addEventListener('click', function () { closeSheet('sheetSend'); state.send = null; previewCleanup(); });
    $('#btnShare').addEventListener('click', shareWhole);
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
    on('#pvPrev', 'click', function () { previewScrollToPage(Math.max(1, PV.cur - 1)); });
    on('#pvNext', 'click', function () { previewScrollToPage(Math.min(PV.canvases.length, PV.cur + 1)); });
    var pvScroll = $('#previewScroll');
    if (pvScroll) pvScroll.addEventListener('scroll', function () {
      if (PV.raf) return;
      PV.raf = requestAnimationFrame(function () { PV.raf = 0; updatePreviewNav(); });
    }, { passive: true });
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

    /* 파일 직접 선택 → 이 기기(IndexedDB)에 보관 */
    $('#btnPick').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', async function () {
      var f = $('#fileInput').files && $('#fileInput').files[0];
      if (!f) return;
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { toast('PDF 파일만 열 수 있습니다.'); return; }
      try {
        await addLocalPdf(f);
      } catch (e) {
        toast('기기에 보관하지 못했습니다 — ' + (e.message || '저장 실패'), 3600);
      }
      $('#fileInput').value = '';
    });

    /* 설정 */
    on('#btnPing', 'click', doPing);
    on('#btnSaveConn', 'click', saveConn);
    on('#btnDisconnect', 'click', disconnect);
    on('#btnSyncNow', 'click', function () {
      if (googleConnected()) {
        $('#syncStatus').textContent = '동기화 중…';
        driveLoad().then(function () {
          $('#syncStatus').textContent = '마지막 동기화 ' + new Date().toTimeString().slice(0, 5);
        });
        return;
      }
      if (!state.url) { toast('먼저 드라이브를 연결해 주세요.'); return; }
      $('#syncStatus').textContent = '동기화 중…';
      loadFiles().then(function () {
        $('#syncStatus').textContent = '마지막 동기화 ' + new Date().toTimeString().slice(0, 5);
      });
    });

    /* 가이드 */
    on('#btnCopyCode', 'click', copyGuideCode);
    on('#btnCopyMsg', 'click', copyShareMsg);
    on('#btnGuideToSettings', 'click', function () { closeSheet('sheetGuide'); openSettings(); });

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
    updateGoogleCard();
    if (state.demo) return;
    reloadLocal().then(function () { render(); updateGoogleCard(); });
    if (state.conn === 'google') trySilentLogin();
    else if (state.conn === 'apps' && state.url) loadFiles({ silent: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
