/* ============================================================
   KB 가설동 동의서 — 화면 로직 (v1.0.0)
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
    guardian: false,
    blob: null,
    blobKey: '',
    folderUrl: ''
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

  /* ---------------- 동의 항목 목록 ---------------- */
  function renderItems() {
    var list = $('#itemList');
    list.innerHTML = '';
    var lastPage = -1;
    Core.FORM.boxes.forEach(function (b) {
      if (b.page !== lastPage) {
        lastPage = b.page;
        var head = document.createElement('div');
        head.className = 'secrow';
        head.style.margin = '10px 0 2px';
        head.innerHTML = '<b>' + (b.page + 1) + '쪽 · ' + b.sec + '</b>';
        list.appendChild(head);
      }
      var row = document.createElement('label');
      row.className = 'item';
      row.innerHTML =
        '<span class="pg">' + (b.page + 1) + 'p</span>' +
        '<span class="lb">' + b.label + '<small>동의함 체크</small></span>' +
        '<span class="sw"><input type="checkbox" data-box="' + b.id + '"' + (state.boxes[b.id] ? ' checked' : '') + ' /><i></i></span>';
      list.appendChild(row);
    });
    $$('input[data-box]', list).forEach(function (inp) {
      inp.addEventListener('change', function () {
        state.boxes[inp.getAttribute('data-box')] = inp.checked;
        state.blobKey = '';
      });
    });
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
      ctx.font = 'italic 600 ' + Math.round(canvas.height * 0.32) + 'px "Noto Serif KR",Georgia,serif';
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
  async function loadPdfBytes(bytes, fileName) {
    if (!bytes || bytes.length < 1000) { toast('PDF 파일이 비어 있습니다.'); return; }
    var head = String.fromCharCode.apply(null, bytes.subarray(0, 5));
    if (head !== '%PDF-') { toast('PDF 파일이 아닙니다. 파일을 확인해 주세요.'); return; }
    state.srcBytes = bytes;
    state.fileName = fileName || '가설동 동의서.pdf';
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
    $('#loadedMeta').textContent = (state.name ? state.name + ' · ' : '') + pages + '쪽';
    $('#factName').textContent = state.name || '(자동 추출 실패 — 이름으로 서명할 때 직접 입력)';
    $('#factFax').textContent = state.fax;
    $('#factPages').textContent = pages + '쪽';
    show($('#loadedBar'), true);
    show($('#facts'), true);
    show($('#cardItems'), true);
    show($('#cardSign'), true);
    show($('#cardSend'), true);
    show($('#bottomBar'), true);
    $('#inFax').value = state.fax;
    updateFaxShow();

    if (pages < 3) toast('3쪽짜리 KB 동의서가 아닌 것 같습니다. 그래도 아래 칸 기준으로 채웁니다.', 3600);

    /* 서명 패드는 화면에 나타난 뒤 크기를 잡는다 */
    setTimeout(function () { Object.keys(pads).forEach(function (k) { pads[k].resize(); }); }, 60);
    $('#cardItems').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function clearFile() {
    state.srcBytes = null; state.fileName = ''; state.blob = null; state.blobKey = '';
    state.sig = { signer: null, guardian1: null, guardian2: null };
    state.usingName = { signer: false, guardian1: false, guardian2: false };
    show($('#loadedBar'), false); show($('#facts'), false);
    show($('#cardItems'), false); show($('#cardSign'), false); show($('#cardSend'), false);
    show($('#bottomBar'), false); show($('#previewBox'), false);
    Object.keys(pads).forEach(function (k) { pads[k].clear(); });
    $('#fileInput').value = '';
  }

  /* ---------------- PDF 만들기 ---------------- */
  function marksFor() {
    var marks = {};
    var keys = ['signer', 'guardian1', 'guardian2'];
    keys.forEach(function (k) {
      if (k !== 'signer' && !state.guardian) return;
      if (state.sig[k]) marks[k] = { dataUrl: state.sig[k] };
      else if (state.usingName[k] && state.name) marks[k] = { text: state.name };
    });
    return marks;
  }

  function stateKey() {
    return JSON.stringify({
      b: state.boxes, d: state.dateOn ? state.date : null,
      s: { signer: state.sig.signer ? state.sig.signer.length : 0, guardian1: state.guardian && state.sig.guardian1 ? state.sig.guardian1.length : 0, guardian2: state.guardian && state.sig.guardian2 ? state.sig.guardian2.length : 0 },
      n: state.usingName, g: state.guardian, f: state.fileName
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
          return;
        } catch (e) { /* 사용자가 취소했거나 공유 실패 → 저장으로 폴백 */ }
      }
      downloadBlob(blob);
      toast('이 브라우저에서는 바로 공유가 안 됩니다. PDF를 저장했으니 모바일팩스 앱에서 골라 주세요.', 4200);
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

  async function listFolder() {
    var url = ($('#inAppsUrl').value || state.folderUrl || '').trim();
    if (!url) { toast('Apps Script 웹앱 URL을 먼저 넣어 주세요.'); return; }
    var box = $('#folderList');
    box.innerHTML = '<div class="empty">불러오는 중…</div>';
    try {
      var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=list');
      if (!data || data.ok !== true) throw new Error((data && data.error) || '응답을 읽지 못했습니다.');
      var files = data.files || [];
      box.innerHTML = '';
      if (!files.length) { box.innerHTML = '<div class="empty">폴더에 PDF가 없습니다.</div>'; return; }
      files.forEach(function (f) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fileitem';
        btn.innerHTML = '<span class="nm">' + escapeHtml(f.name || '') + '</span><span class="dt">' + escapeHtml(f.updatedText || '') + '</span>';
        btn.addEventListener('click', function () { openFolderFile(url, f); });
        box.appendChild(btn);
      });
    } catch (e) {
      box.innerHTML = '<div class="empty">' + escapeHtml(e.message || '목록을 불러오지 못했습니다.') + '</div>';
    }
  }

  async function openFolderFile(url, f) {
    toast('PDF를 가져오는 중…', 1800);
    try {
      var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=file&id=' + encodeURIComponent(f.id), 30000);
      if (!data || data.ok !== true || !data.data) throw new Error((data && data.error) || '파일을 받지 못했습니다.');
      var bytes = base64ToBytes(data.data);
      closeSheet($('#sheetFolder'));
      await loadPdfBytes(bytes, data.name || f.name || '가설동 동의서.pdf');
      toast('폴더에서 불러왔습니다.', 2000);
    } catch (e) {
      toast(e.message || '파일을 불러오지 못했습니다.', 3200);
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
    renderItems();
    syncDateInputs();
    bindFax();
    $('#inFax').value = state.fax;

    pads.signer = createPad($('#padSigner'), $('#hintSigner'), 'signer');
    pads.g1 = createPad($('#padG1'), $('#hintG1'), 'guardian1');
    pads.g2 = createPad($('#padG2'), $('#hintG2'), 'guardian2');

    $('#dropZone').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      try { await loadPdfBytes(await readFileBytes(f), f.name); }
      catch (err) { toast('파일을 여는 데 실패했습니다.'); }
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      $('#dropZone').addEventListener(ev, function (e) { e.preventDefault(); $('#dropZone').classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      $('#dropZone').addEventListener(ev, function (e) { e.preventDefault(); $('#dropZone').classList.remove('over'); });
    });
    $('#dropZone').addEventListener('drop', async function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      try { await loadPdfBytes(await readFileBytes(f), f.name); }
      catch (err) { toast('파일을 여는 데 실패했습니다.'); }
    });
    $('#btnClearFile').addEventListener('click', clearFile);

    $('#btnAllOn').addEventListener('click', function () {
      Core.FORM.boxes.forEach(function (b) { state.boxes[b.id] = true; });
      renderItems(); state.blobKey = '';
    });
    $('#btnAllOff').addEventListener('click', function () {
      Core.FORM.boxes.forEach(function (b) { state.boxes[b.id] = false; });
      renderItems(); state.blobKey = '';
    });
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
    $('#btnClearG1').addEventListener('click', function () { pads.g1.clear(); });
    $('#btnClearG2').addEventListener('click', function () { pads.g2.clear(); });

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
      if (state.folderUrl) listFolder();
    });
    $('#btnFolderSave').addEventListener('click', function () {
      state.folderUrl = ($('#inAppsUrl').value || '').trim();
      try { localStorage.setItem(LS_FOLDER, state.folderUrl); } catch (e) { }
      toast(state.folderUrl ? '저장했습니다. [파일 목록]을 눌러 확인하세요.' : 'URL을 비웠습니다.');
    });
    $('#btnFolderList').addEventListener('click', listFolder);
    $('#btnSheetClose').addEventListener('click', function () { closeSheet($('#sheetFolder')); });
    $('#btnHelp').addEventListener('click', function () { $('#sheetHelp').classList.add('show'); });
    $('#btnHelpClose').addEventListener('click', function () { closeSheet($('#sheetHelp')); });
    $$('.sheet').forEach(function (s) {
      s.addEventListener('click', function (e) { if (e.target === s) closeSheet(s); });
    });

    window.addEventListener('resize', function () {
      Object.keys(pads).forEach(function (k) {
        if (pads[k] && !$('#cardSign').classList.contains('hidden')) pads[k].resize();
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
