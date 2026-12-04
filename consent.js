/* ============================================================
   KB 가설동 동의서 — 화면 로직 (v1.1.0)
   체크·날짜·서명을 넣어 완성 PDF를 만들고 모바일팩스로 넘긴다.
   실제 PDF 그리기는 consent-core.js 가 맡는다(로컬 테스트와 같은 코드).
   ============================================================ */
(function () {
  'use strict';

  var Core = window.ConsentCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var LS_FOLDER = 'cm.consent.folderUrl';
  var LS_FAX = 'cm.consent.fax';
  var LS_SENT = 'cm.consent.sent';
  var DEFAULT_FAX = '0505-136-4945';

  var state = {
    srcBytes: null,
    fileName: '',
    pageCount: 0,
    name: '',
    fax: DEFAULT_FAX,
    boxes: {},
    date: Core.todayParts(),
    dateOn: true,
    sig: { signer: null, guardian1: null, guardian2: null },
    usingName: { signer: false, guardian1: false, guardian2: false },
    gname: { guardian1: '', guardian2: '' },
    guardian: false,
    blob: null,
    blobKey: '',
    folderUrl: '',
    folderFiles: [],
    showSent: false,
    fileId: '',
    loading: false
  };
  Core.FORM.boxes.forEach(function (b) { state.boxes[b.id] = true; });

  var fontBytesCache = null;
  var previewUrl = null;

  /* ---------------- 공용 UI ---------------- */
  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }
  function show(el, on) { if (el) el.classList.toggle('hidden', !on); }

  function copyText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(String(text)).then(function () { resolve(true); }, function () { resolve(legacyCopy(text)); });
      } else resolve(legacyCopy(text));
    });
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = String(text); ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove(); return !!ok;
    } catch (e) { return false; }
  }

  function readFileBytes(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(new Uint8Array(fr.result)); };
      fr.onerror = function () { reject(new Error('파일을 읽지 못했습니다.')); };
      fr.readAsArrayBuffer(file);
    });
  }
  function base64ToBytes(b64) {
    var bin = atob(String(b64 || '').replace(/\s+/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* ---------------- 화면 전환 ---------------- */
  function showFiles() {
    show($('#cardFiles'), true);
    show($('#cardWrite'), false);
    show($('#bottomBar'), false);
  }
  function showWrite() {
    show($('#cardFiles'), false);
    show($('#cardWrite'), true);
    show($('#bottomBar'), true);
  }

  function syncDateInputs() {
    $('#inYear').value = state.date.year || '';
    $('#inMonth').value = state.date.month || '';
    $('#inDay').value = state.date.day || '';
  }
  function readDateInputs() {
    var y = ($('#inYear').value || '').replace(/\D/g, '').slice(0, 2);
    var m = ($('#inMonth').value || '').replace(/\D/g, '').slice(0, 2);
    var d = ($('#inDay').value || '').replace(/\D/g, '').slice(0, 2);
    $('#inYear').value = y; $('#inMonth').value = m; $('#inDay').value = d;
    state.date = { year: y, month: m, day: d };
    state.dateOn = !!(y && m && d);
    state.blobKey = '';
  }

  /* ---------------- 서명 패드 ---------------- */
  function createPad(canvas, hint, key) {
    var ctx = canvas.getContext('2d');
    var drawing = false, last = null, dpr = 1;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var prev = state.sig[key];
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#12233a';
      ctx.lineWidth = 3.0 * dpr;
      if (prev) drawImage(prev);
    }
    function drawImage(dataUrl) {
      var img = new Image();
      img.onload = function () {
        // 투명 여백이 잘린 이미지이므로 캔버스 안에 맞춰 그린다
        var s = Math.min(canvas.width / img.width, canvas.height / img.height);
        var w = img.width * s, h = img.height * s;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      };
      img.src = dataUrl;
    }
    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height)
      };
    }
    function dot(p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = '#12233a';
      ctx.fill();
    }
    function seg(a, b) {
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    function begin(e) {
      if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
      if (state.usingName[key]) {
        // '이름으로 대신' 미리보기가 그려진 캔버스에 직접 쓰기 시작하면 미리보기를 걷어낸다
        state.usingName[key] = false;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      drawing = true;
      last = pos(e);
      dot(last);
      if (hint) hint.style.display = 'none';
      canvas.classList.add('signed');
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { } }
      e.preventDefault();
    }
    function move(e) {
      if (!drawing) return;
      var p = pos(e);
      seg(last, p);
      last = p;
      e.preventDefault();
    }
    function end(e) {
      if (!drawing) return;
      drawing = false;
      commit();
      if (e) e.preventDefault();
    }
    canvas.addEventListener('pointerdown', begin);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', function (e) { if (drawing) end(e); });

    /* 잉크 영역만 잘라 투명 PNG 로 */
    function commit() {
      var w = canvas.width, h = canvas.height;
      var img = ctx.getImageData(0, 0, w, h);
      var d = img.data;
      var minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) { state.sig[key] = null; return; }
      var pad = Math.round(6 * dpr);
      minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
      maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
      var cw = maxX - minX + 1, ch = maxY - minY + 1;
      var out = document.createElement('canvas');
      out.width = cw; out.height = ch;
      var octx = out.getContext('2d');
      octx.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
      var id = octx.getImageData(0, 0, cw, ch);
      var od = id.data;
      for (var i = 0; i < od.length; i += 4) {
        if (od[i + 3] < 24) { od[i + 3] = 0; }
        else { od[i] = 18; od[i + 1] = 35; od[i + 2] = 58; od[i + 3] = 255; }
      }
      octx.putImageData(id, 0, 0);
      state.sig[key] = out.toDataURL('image/png');
      state.usingName[key] = false;
      state.blobKey = '';
    }

    function clear() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      state.sig[key] = null;
      state.usingName[key] = false;
      state.blobKey = '';
      canvas.classList.remove('signed');
      if (hint) hint.style.display = '';
    }

    function previewName(text) {
      if (!canvas.width) resize();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#12233a';
      ctx.font = '600 ' + Math.round(canvas.height * 0.30) + 'px "Noto Sans KR",-apple-system,"Malgun Gothic",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(text || ''), canvas.width / 2, canvas.height * 0.52);
      if (hint) hint.style.display = 'none';
      canvas.classList.add('signed');
    }

    resize();
    return { resize: resize, clear: clear, previewName: previewName, key: key };
  }

  var pads = {};

  /* ---------------- PDF 불러오기 ---------------- */
  async function loadPdfBytes(bytes, fileName, opts) {
    opts = opts || {};
    if (!bytes || bytes.length < 1000) { toast('PDF 파일이 비어 있습니다.'); return; }
    var head = String.fromCharCode.apply(null, bytes.subarray(0, 5));
    if (head !== '%PDF-') { toast('PDF 파일이 아닙니다. 파일을 확인해 주세요.'); return; }
    state.srcBytes = bytes;
    state.fileName = fileName || '가설동 동의서.pdf';
    state.fileId = (opts.fileId || '').trim();
    state.blob = null; state.blobKey = '';
    var info = { name: '', fax: '', text: '' };
    try { info = await Core.extractInfo(bytes); } catch (e) { /* 추출 실패해도 진행 */ }
    state.name = info.name || '';
    state.fax = info.fax || localStorage.getItem(LS_FAX) || DEFAULT_FAX;
    var pages = 0;
    try {
      var doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      pages = doc.getPageCount();
    } catch (e) { pages = 3; }
    state.pageCount = pages;

    $('#loadedName').textContent = state.fileName;
    var meta = (state.name ? state.name + ' · ' : '') + pages + '쪽';
    if (isSent({ id: state.fileId, name: state.fileName })) meta += ' · 발송 완료';
    $('#loadedMeta').textContent = meta;
    $('#factName').textContent = state.name || '(자동 추출 실패 — 이름으로 서명할 때 직접 입력)';
    $('#factFax').textContent = state.fax;
    updateFactDate();
    showWrite();
    $('#inFax').value = state.fax;
    updateFaxShow();

    if (pages < 3) toast('3쪽짜리 KB 동의서가 아닌 것 같습니다. 그래도 아래 칸 기준으로 채웁니다.', 3600);

    /* 서명 패드는 화면에 나타난 뒤 크기를 잡는다 */
    setTimeout(function () { Object.keys(pads).forEach(function (k) { pads[k].resize(); }); }, 60);
    if (!opts.silent) $('#cardWrite').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateFactDate() {
    var d = state.date || {};
    var el = $('#factDate');
    if (!el) return;
    el.textContent = (d.year && d.month && d.day)
      ? '20' + d.year + '년 ' + Number(d.month) + '월 ' + Number(d.day) + '일 (자동 기입)'
      : '(날짜 미기입)';
  }

  function clearFile() {
    state.srcBytes = null; state.fileName = ''; state.blob = null; state.blobKey = ''; state.fileId = '';
    state.sig = { signer: null, guardian1: null, guardian2: null };
    state.usingName = { signer: false, guardian1: false, guardian2: false };
    state.gname = { guardian1: '', guardian2: '' };
    state.guardian = false;
    if ($('#chkGuardian')) $('#chkGuardian').checked = false;
    show($('#guardianPanel'), false);
    if ($('#inG1Name')) $('#inG1Name').value = '';
    if ($('#inG2Name')) $('#inG2Name').value = '';
    show($('#previewBox'), false);
    Object.keys(pads).forEach(function (k) { pads[k].clear(); });
    $('#fileInput').value = '';
    showFiles();
    if (state.folderUrl) loadFileList();
  }

  /* ---------------- PDF 만들기 ---------------- */
  function marksFor() {
    var marks = {};
    if (state.sig.signer) marks.signer = { dataUrl: state.sig.signer };
    else if (state.usingName.signer && state.name) marks.signer = { text: state.name };
    if (state.guardian) {
      ['guardian1', 'guardian2'].forEach(function (k) {
        if (state.sig[k]) marks[k] = { dataUrl: state.sig[k] };
        else if (state.gname[k]) marks[k] = { text: state.gname[k] };   // 이름만 적어둔 경우 그 이름으로 대신
        else if (state.usingName[k] && state.name) marks[k] = { text: state.name };
      });
    }
    return marks;
  }

  function stateKey() {
    return JSON.stringify({
      b: state.boxes, d: state.dateOn ? state.date : null,
      s: { signer: state.sig.signer ? state.sig.signer.length : 0, guardian1: state.guardian && state.sig.guardian1 ? state.sig.guardian1.length : 0, guardian2: state.guardian && state.sig.guardian2 ? state.sig.guardian2.length : 0 },
      n: state.usingName, gn: state.gname, g: state.guardian, f: state.fileName
    });
  }

  async function getFontBytes() {
    if (fontBytesCache) return fontBytesCache;
    var res = await fetch('assets/NanumGothic.ttf', { cache: 'force-cache' });
    if (!res.ok) throw new Error('한글 폰트를 불러오지 못했습니다.');
    fontBytesCache = new Uint8Array(await res.arrayBuffer());
    return fontBytesCache;
  }

  async function buildBlob(force) {
    if (!state.srcBytes) throw new Error('동의서 PDF를 먼저 불러오세요.');
    var key = stateKey();
    if (!force && state.blob && state.blobKey === key) return state.blob;
    var marks = marksFor();
    if (!marks.signer) toast('동의자 서명이 비어 있습니다. 그래도 만듭니다.', 2200);
    var fontBytes = null;
    var needText = Object.keys(marks).some(function (k) { return marks[k].text; });
    if (needText) fontBytes = await getFontBytes();
    var out = await Core.buildPdf({
      PDFLib: window.PDFLib,
      fontkit: window.fontkit,
      srcBytes: state.srcBytes,
      fontBytes: fontBytes,
      boxes: state.boxes,
      date: state.dateOn ? state.date : null,
      marks: marks
    });
    state.blob = new Blob([out], { type: 'application/pdf' });
    state.blobKey = key;
    return state.blob;
  }

  function pdfFileName() {
    var who = state.name || '동의서';
    var d = state.dateOn ? String(state.date.year) + state.date.month + state.date.day : 'today';
    return 'KB가설동_' + who + '_20' + d + '.pdf';
  }

  function downloadBlob(blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name || pdfFileName();
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function busy(on) {
    var b = $('#btnShare'), m = $('#btnMake');
    b.disabled = !!on; if (m) m.disabled = !!on;
    if (on) { b.dataset.html = b.innerHTML; b.innerHTML = '만드는 중…'; }
    else if (b.dataset.html) { b.innerHTML = b.dataset.html; }
  }

  async function share() {
    if (!state.srcBytes) { toast('동의서 PDF를 먼저 불러오세요.'); return; }
    busy(true);
    try {
      var blob = await buildBlob();
      var fax = (state.fax || '').trim();
      var copied = fax ? await copyText(fax) : false;
      if (fax) toast(copied ? '팩스번호 ' + fax + ' 복사됨 — 모바일팩스에 붙여넣기' : '팩스번호 ' + fax + ' (복사가 안 되면 직접 입력)', 3200);
      var file = new File([blob], pdfFileName(), { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: pdfFileName() });
          markCurrentSent('발송 완료로 표시했습니다 — 목록에서 숨겼습니다.');
          setTimeout(clearFile, 900);
          return;
        } catch (e) { /* 사용자가 취소했거나 공유 실패 → 저장으로 폴백 */ }
      }
      downloadBlob(blob);
      markCurrentSent('PDF를 저장했습니다. 목록에서 발송 완료로 표시했습니다.');
      setTimeout(clearFile, 1200);
    } catch (err) {
      toast(err && err.message ? err.message : 'PDF를 만들지 못했습니다.', 3600);
    } finally { busy(false); }
  }

  async function makeAndThen(fn) {
    if (!state.srcBytes) { toast('동의서 PDF를 먼저 불러오세요.'); return; }
    busy(true);
    try { var blob = await buildBlob(); await fn(blob); }
    catch (err) { toast(err && err.message ? err.message : 'PDF를 만들지 못했습니다.', 3600); }
    finally { busy(false); }
  }

  async function preview() {
    await makeAndThen(async function (blob) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob);
      $('#previewFrame').src = previewUrl;
      show($('#previewBox'), true);
      $('#previewBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('미리보기 — 3쪽 서명·날짜를 확인하세요.', 2600);
    });
  }

  /* ---------------- 팩스번호 ---------------- */
  function updateFaxShow() {
    $('#faxShow').textContent = (state.fax || '').trim() || DEFAULT_FAX;
  }
  function bindFax() {
    var inp = $('#inFax');
    inp.addEventListener('input', function () {
      state.fax = inp.value.trim();
      updateFaxShow();
      try { localStorage.setItem(LS_FAX, state.fax); } catch (e) { }
    });
  }

  /* ---------------- 구글 드라이브 ‘가설동’ 폴더 ---------------- */
  function jsonp(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var cb = 'cmcb_' + Math.random().toString(36).slice(2);
      var script = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () { finish(new Error('시간 초과')); }, timeoutMs || 15000);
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
      script.src = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'callback=' + cb + '&_=' + Date.now();
      document.body.appendChild(script);
    });
  }

  /* ---------------- 발송 완료 표시 (localStorage) ---------------- */
  function loadSent() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_SENT) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function saveSent(arr) {
    try { localStorage.setItem(LS_SENT, JSON.stringify(arr.slice(0, 200))); } catch (e) { }
  }
  function sameFile(a, b) {
    if (a.id && b.id) return a.id === b.id;
    return !!(a.name && b.name && a.name === b.name);
  }
  function isSent(f) {
    return loadSent().some(function (r) { return sameFile(r, f); });
  }
  function markSent(f) {
    if (!f || (!f.id && !f.name)) return;
    var arr = loadSent().filter(function (r) { return !sameFile(r, f); });
    arr.unshift({ id: f.id || '', name: f.name || '', at: new Date().toISOString() });
    saveSent(arr);
  }
  function unmarkSent(f) {
    saveSent(loadSent().filter(function (r) { return !sameFile(r, f); }));
  }
  function markCurrentSent(note) {
    var f = { id: state.fileId || '', name: state.fileName || '' };
    if (!f.id && !f.name) return;
    markSent(f);
    if (note) toast(note, 3000);
    if (state.folderUrl) loadFileList();
  }

  /* ---------------- 가설동 폴더 목록 ---------------- */
  async function loadFileList() {
    var url = (state.folderUrl || $('#inAppsUrl').value || '').trim();
    if (!url) {
      show($('#noFolderHint'), true);
      show($('#folderList'), false);
      $('#fileCountBadge').textContent = '📁 연결 필요';
      return;
    }
    show($('#noFolderHint'), false);
    show($('#folderList'), true);
    var box = $('#folderList');
    if (!state.folderFiles.length) {
      box.innerHTML = '<div class="empty">목록을 불러오는 중…</div>';
      $('#fileCountBadge').textContent = '불러오는 중';
    }
    try {
      var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=list');
      if (!data || data.ok !== true) throw new Error((data && data.error) || '응답을 읽지 못했습니다.');
      state.folderFiles = data.files || [];
      renderFolderList();
    } catch (e) {
      box.innerHTML = '<div class="empty">목록을 불러오지 못했습니다 — ' + escapeHtml(e.message || '연결 실패') +
        '<br><span style="color:#93a1b4">PDF 파일 직접 선택으로도 만들 수 있습니다.</span></div>';
      $('#fileCountBadge').textContent = '목록 실패';
      show($('#noFolderHint'), true);
    }
  }

  function renderFolderList() {
    var box = $('#folderList');
    var all = state.folderFiles || [];
    var sentCount = all.filter(isSent).length;
    var badge = $('#fileCountBadge');
    if (badge) badge.textContent = (all.length - sentCount) + '건 대기';
    if (!all.length) { box.innerHTML = '<div class="empty">폴더에 PDF가 없습니다.</div>'; return; }
    var rows = state.showSent ? all : all.filter(function (f) { return !isSent(f); });
    box.innerHTML = '';
    if (!rows.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.innerHTML = '아직 보낼 동의서가 없습니다.<br><span style="color:#93a1b4">발송 완료 ' + sentCount + '건은 아래 <b>완료됨 보기</b>에서 다시 꺼낼 수 있습니다.</span>';
      box.appendChild(e);
    }
    rows.forEach(function (f) {
      var sent = isSent(f);
      var row = document.createElement('div');
      row.className = 'fileitem' + (sent ? ' sent' : '');
      row.innerHTML =
        '<span class="nmbt">' +
        '<span class="nm">' + escapeHtml(f.name || '') + (sent ? '<span class="sentbadge">발송 완료</span>' : '') + '</span>' +
        '<span class="dt">' + escapeHtml(f.updatedText || '') + (f.size ? ' · ' + Math.round(f.size / 1024) + 'KB' : '') + '</span>' +
        '</span>' +
        '<button type="button" class="go">작성하기</button>' +
        '<button type="button" class="markbtn">' + (sent ? '되돌리기' : '발송 완료') + '</button>';
      row.querySelector('.go').addEventListener('click', function () { openFolderFile(f); });
      row.querySelector('.markbtn').addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (sent) { unmarkSent(f); toast('발송 완료를 되돌렸습니다.'); }
        else { markSent(f); toast('발송 완료로 표시했습니다.'); }
        renderFolderList();
      });
      box.appendChild(row);
    });
    if (sentCount) {
      var t = document.createElement('button');
      t.type = 'button';
      t.className = 'linkbtn senttoggle';
      t.textContent = state.showSent ? '완료됨 감추기' : '완료됨 보기 (' + sentCount + '건)';
      t.addEventListener('click', function () {
        state.showSent = !state.showSent;
        renderFolderList();
      });
      box.appendChild(t);
    }
  }

  async function openFolderFile(f) {
    var url = (state.folderUrl || $('#inAppsUrl').value || '').trim();
    if (!url) { toast('📁 구글 드라이브 연결이 필요합니다.', 3000); return; }
    toast('PDF를 가져오는 중…', 1800);
    try {
      var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=file&id=' + encodeURIComponent(f.id), 30000);
      if (!data || data.ok !== true || !data.data) throw new Error((data && data.error) || '파일을 받지 못했습니다.');
      var bytes = base64ToBytes(data.data);
      closeSheet($('#sheetFolder'));
      await loadPdfBytes(bytes, data.name || f.name || '가설동 동의서.pdf', { fileId: f.id });
      toast('서류를 열었습니다 — 서명하고 보내세요.', 2200);
    } catch (e) {
      toast(e.message || '파일을 불러오지 못했습니다.', 3200);
    }
  }

  /* ---------------- 열 때 동작 ----------------
     · 기본: 첫 화면에 미발송 목록을 띄운다.
     · ?fileId=… : 그 파일을 바로 작성 화면으로 연다.
     · ?auto=1   : 미발송 최신 파일을 바로 작성 화면으로 (북마크용)
     · ?auto=0   : 목록만 (파일 자동 열기 없음)
     · ?apps=URL : 폴더 URL 지정/변경
     Apps Script 에 action=latest 가 없으면(구버전 배포) list → 첫 파일로 대신한다. */
  function note(msg, busy) {
    var el = $('#autoNote');
    if (!el) return;
    el.innerHTML = (busy ? '<span class="sp"></span>' : '') + '<span>' + msg + '</span>';
    show(el, true);
  }

  async function requestLatest(url) {
    try {
      var d = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=latest', 45000);
      if (d && d.ok === true && d.data) {
        return { bytes: base64ToBytes(d.data), name: d.name || '가설동 동의서.pdf', id: d.id || '' };
      }
    } catch (e) { /* 구버전 배포 — 아래 목록 방식으로 */ }
    var list = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=list', 20000);
    if (!list || list.ok !== true) throw new Error((list && list.error) || '폴더 목록을 받지 못했습니다.');
    var files = list.files || [];
    if (!files.length) throw new Error('가설동 폴더에 PDF가 없습니다.');
    var first = files[0];
    var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=file&id=' + encodeURIComponent(first.id), 45000);
    if (!data || data.ok !== true || !data.data) throw new Error((data && data.error) || '파일을 받지 못했습니다.');
    return { bytes: base64ToBytes(data.data), name: data.name || first.name || '가설동 동의서.pdf', id: first.id || '' };
  }

  async function requestFileById(url, id) {
    var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=file&id=' + encodeURIComponent(id), 45000);
    if (!data || data.ok !== true || !data.data) throw new Error((data && data.error) || '파일을 받지 못했습니다.');
    return { bytes: base64ToBytes(data.data), name: data.name || '가설동 동의서.pdf', id: id };
  }

  function params() {
    try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); }
  }

  async function boot() {
    var p = params();
    var apps = (p.get('apps') || p.get('folderUrl') || p.get('folder') || '').trim();
    if (apps) {
      state.folderUrl = apps;
      $('#inAppsUrl').value = apps;
      try { localStorage.setItem(LS_FOLDER, apps); } catch (e) { }
    }
    var fileId = (p.get('fileId') || p.get('file') || p.get('id') || '').trim();
    var auto = (p.get('auto') || '').trim();

    /* 1) 목록 먼저 */
    if (auto !== '1' && !fileId) {
      if (state.folderUrl) loadFileList();
      else { show($('#noFolderHint'), true); show($('#folderList'), false); $('#fileCountBadge').textContent = '📁 연결 필요'; }
      return;   // 기본은 목록 화면에서 멈춘다
    }

    /* 2) fileId / auto=1 → 바로 작성 화면 */
    var url = (state.folderUrl || '').trim();
    if (!url) {
      note('📁 구글 드라이브(Apps Script) URL 이 없습니다. 상단 📁 에서 한 번 연결해 주세요.', false);
      show($('#noFolderHint'), true);
      return;
    }
    state.loading = true;
    note(fileId ? '지정한 서류를 여는 중…' : '미발송 최신 서류를 여는 중…', true);
    try {
      var got = fileId ? await requestFileById(url, fileId) : await requestLatest(url);
      if (!fileId) {
        /* 이미 보낸 파일이면 목록에서 미발송 최신을 다시 고른다 */
        if (isSent(got)) {
          try {
            var list = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=list', 20000);
            var pick = (list && list.files ? list.files : []).filter(function (f) { return !isSent(f); })[0];
            if (pick) got = await requestFileById(url, pick.id);
          } catch (e) { }
        }
      }
      await loadPdfBytes(got.bytes, got.name, { silent: true, fileId: got.id });
      show($('#autoNote'), false);
    } catch (e) {
      note('자동으로 열지 못했습니다 — ' + escapeHtml(e.message || '연결 실패') + '<br><span style="color:#5d6b7d">아래 목록에서 골라 주세요.</span>', false);
      if (state.folderUrl) loadFileList();
    } finally {
      state.loading = false;
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function closeSheet(el) { el.classList.remove('show'); }

  /* ---------------- 초기화 ---------------- */
  function init() {
    syncDateInputs();
    bindFax();
    $('#inFax').value = state.fax;

    pads.signer = createPad($('#padSigner'), $('#hintSigner'), 'signer');
    pads.g1 = createPad($('#padG1'), $('#hintG1'), 'guardian1');
    pads.g2 = createPad($('#padG2'), $('#hintG2'), 'guardian2');

    $('#btnPickFile').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      try { await loadPdfBytes(await readFileBytes(f), f.name); }
      catch (err) { toast('파일을 여는 데 실패했습니다.'); }
    });
    $('#btnClearFile').addEventListener('click', clearFile);

    ['#inYear', '#inMonth', '#inDay'].forEach(function (sel) {
      $(sel).addEventListener('input', readDateInputs);
      $(sel).addEventListener('blur', readDateInputs);
    });
    $('#btnToday').addEventListener('click', function () {
      state.date = Core.todayParts();
      syncDateInputs(); readDateInputs();
      toast('오늘 날짜로 채웠습니다.');
    });

    $('#btnTypeName').addEventListener('click', function () {
      if (!state.name) {
        var v = window.prompt('서명에 넣을 이름을 입력하세요', '');
        if (!v) return;
        state.name = v.trim();
        $('#factName').textContent = state.name;
      }
      pads.signer.clear();
      state.usingName.signer = true;
      state.blobKey = '';
      pads.signer.previewName(state.name);
      toast('이름으로 서명합니다: ' + state.name, 2200);
    });
    $('#btnClearSigner').addEventListener('click', function () { pads.signer.clear(); });

    /* 친권자 이름 입력 + 이름으로 대신 */
    function bindGuardian(k, padKey, inputSel, hintSel) {
      var input = $(inputSel);
      if (input) {
        input.addEventListener('input', function () {
          var v = (input.value || '').trim();
          state.gname[k] = v;
          state.blobKey = '';
          var hint = $(hintSel);
          if (state.usingName[k] && v) pads[padKey].previewName(v);
          if (!state.sig[k] && hint) {
            hint.style.display = '';
            hint.textContent = v
              ? v + ' 이름으로 서명됩니다 · 직접 쓰려면 여기에'
              : (k === 'guardian1' ? '친권자1 서명' : '친권자2 서명 (없으면 비워 두세요)');
          }
        });
      }
      return function useName() {
        var v = input ? (input.value || '').trim() : '';
        if (!v && state.name) { v = state.name; if (input) input.value = v; }
        if (!v) {
          var ask = window.prompt((k === 'guardian1' ? '친권자1' : '친권자2') + ' 이름을 입력하세요', '');
          if (!ask) return;
          v = ask.trim();
          if (input) input.value = v;
        }
        state.gname[k] = v;
        state.usingName[k] = true;
        state.blobKey = '';
        if (state.sig[k]) { /* 손글씨를 지우고 이름으로 바꿔 준다 */ }
        state.sig[k] = null;
        pads[padKey].previewName(v);
        toast('이름으로 서명합니다: ' + v, 2200);
      };
    }
    var useG1 = bindGuardian('guardian1', 'g1', '#inG1Name', '#hintG1');
    var useG2 = bindGuardian('guardian2', 'g2', '#inG2Name', '#hintG2');
    $('#btnTypeG1').addEventListener('click', useG1);
    $('#btnTypeG2').addEventListener('click', useG2);

    $('#btnClearG1').addEventListener('click', function () { pads.g1.clear(); state.usingName.guardian1 = false; });
    $('#btnClearG2').addEventListener('click', function () { pads.g2.clear(); state.usingName.guardian2 = false; });

    $('#chkGuardian').addEventListener('change', function (e) {
      state.guardian = e.target.checked;
      show($('#guardianPanel'), state.guardian);
      state.blobKey = '';
      if (state.guardian) {
        setTimeout(function () { pads.g1.resize(); pads.g2.resize(); }, 40);
        $('#guardianPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    $('#btnShare').addEventListener('click', share);
    $('#btnMake').addEventListener('click', function () {
      makeAndThen(function (blob) { downloadBlob(blob); toast('완성본을 저장했습니다.', 2600); });
    });
    $('#btnDownload').addEventListener('click', function () {
      makeAndThen(function (blob) { downloadBlob(blob); toast('완성본을 저장했습니다.', 2600); });
    });
    $('#btnPreview').addEventListener('click', preview);
    $('#btnFaxCopy').addEventListener('click', async function () {
      var ok = await copyText((state.fax || '').trim());
      toast(ok ? '팩스번호를 복사했습니다.' : '복사가 안 됩니다. 번호를 직접 입력하세요.');
    });

    /* 폴더 설정 */
    state.folderUrl = localStorage.getItem(LS_FOLDER) || '';
    $('#inAppsUrl').value = state.folderUrl;
    $('#btnFolder').addEventListener('click', function () {
      $('#sheetFolder').classList.add('show');
    });
    $('#btnFolderSave').addEventListener('click', function () {
      state.folderUrl = ($('#inAppsUrl').value || '').trim();
      try { localStorage.setItem(LS_FOLDER, state.folderUrl); } catch (e) { }
      toast(state.folderUrl ? '저장했습니다. 목록을 불러옵니다.' : 'URL을 비웠습니다.');
      closeSheet($('#sheetFolder'));
      if (state.folderUrl) loadFileList(); else clearFile();
    });
    $('#btnFolderList').addEventListener('click', function () {
      if (!state.folderUrl) { toast('URL을 먼저 저장해 주세요.'); return; }
      closeSheet($('#sheetFolder'));
      loadFileList();
    });
    $('#btnSheetClose').addEventListener('click', function () { closeSheet($('#sheetFolder')); });
    $('#btnHelp').addEventListener('click', function () { $('#sheetHelp').classList.add('show'); });
    $('#btnHelpClose').addEventListener('click', function () { closeSheet($('#sheetHelp')); });
    $$('.sheet').forEach(function (s) {
      s.addEventListener('click', function (e) { if (e.target === s) closeSheet(s); });
    });

    window.addEventListener('resize', function () {
      Object.keys(pads).forEach(function (k) {
        if (pads[k] && !$('#cardWrite').classList.contains('hidden')) pads[k].resize();
      });
    });

    /* 열자마자: 목록(기본) 또는 ?fileId= 로 지정한 서류의 작성 화면 */
    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
