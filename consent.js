/* ============================================================
   가설동 동의서 — 화면 로직 (v2.2.4)
   KB손보 · 메리츠 · 삼성화재 · DB손보 4개사. 체크·날짜·성명·서명을 넣어
   완성 PDF를 만들고 모바일팩스로 넘긴다.
   실제 PDF 그리기는 consent-core.js 가 맡는다(로컬 테스트와 같은 코드).

   v2.2.4
   · 팀원용 웹(깃허브 페이지 + Apps Script) 버전의 공유(모바일팩스) 수정.
     누르면 공유 창이 안 열리고 파일만 저장되거나 화면이 닫히면서 '발송완료'로
     넘어가던 문제. ① 미리 만들어 둔 완성본(state.blob)이 있으면 await 없이 그
     자리에서 navigator.share 를 부른다(누른 손짓이 살아 있어야 공유 창이 열린다).
     ② 발송 완료 표시는 공유 창이 실제로 열렸다가 성공(resolve)했을 때만 한다.
     취소(AbortError)는 토스트만, 차단·미지원이면 PDF를 저장하고 안내 패널
     (#sendPanel)에서 '📤 공유 창 다시 열기 / ✓ 발송 완료로 표시 / ← 목록으로'를
     고르게 한다. 2026-12-08.

   v2.2.3
   · 팀원 배포용 — Apps Script 주소(?apps=)로 붙는 모드에서도 목록 응답의
     insurer·folder 를 읽어 회사 배지·회사 필터가 미니앱과 같이 뜨게 했다.
     폴더 이름(KB손보·메리츠·삼성화재·DB손보)만 와도 회사를 알아본다.
     목록이 비었을 때는 서버가 준 안내문을 그대로 보여 준다.
   · '이름으로 대신' 글꼴은 미니앱 백엔드가 있을 때만 그쪽에서 받는다
     (깃허브 페이지 + Apps Script 모드에서 글꼴을 못 받아 PDF가 막히던 문제).

   v2.2.2
   · 미성년 자녀(피보험자)도 손글씨로 직접 서명한다 — DB손보 4쪽 합본에서
     자녀 칸마다 '피보험자(미성년) 서명 — 이름' 패드를 따로 하나 더 둔다.
     자녀 패드에 쓴 서명은 그 자녀의 동의자 '서명 또는 날인' 칸으로 가고,
     비워 두면 지금처럼 그 칸에 자녀 이름이 들어간다. 성인 단독 서류는 패드 1개 그대로.
   · 버튼 문구: '공유 시트 열기 (PDF)' → '모바일팩스로 보내기 (공유 창 열기)'. 2026-12-07.

   v2.2.1
   · DB손보는 동의자 '서명 또는 날인' 칸이 비지 않게 피보험자 이름을 넣는다
     (미성년은 법정대리인이 서명해도 동의자 칸에 이름이 남는다). 2026-12-07.

   v2.2.0
   · DB손보 양식 추가. 4쪽짜리는 두 사람분 합본이라 서명표가 2쪽·4쪽에
     하나씩 있다 — 사람마다 이름을 넣고, 미성년 칸은 법정대리인 이름·서명을
     함께 넣는다. 작성일은 서류에 인쇄된 날짜를 쓴다.
   · 회사별 기본 팩스번호(KB 0505-136-4945 · 메리츠 0505-048-1000 ·
     삼성 0505-166-1001 · DB 0505-180-7015)를 서류 글자에서 못 찾을 때 쓴다.

   v2.0.0 (미니앱) 변경점
   · 드라이브 '가설동' 아래 회사별 폴더(KB손보·메리츠·삼성화재·현대해상)를 함께 읽는다.
     목록에 회사 배지와 회사별 필터 탭을 붙였다.
   · 파일을 열면 그 회사 양식 좌표로 동의함 전부 체크 + 오늘 날짜 + 고객명이 자동으로 들어간다.
     서명은 지금처럼 '이름으로 대신' 또는 손글씨.
   · 파일명(20261206_홍길동_삼성화재_가설동.pdf)에서도 고객명을 뽑는다.
   · 지원하지 않는 회사(현대해상 등)는 안내만 하고 자동 기입하지 않는다.
   v1.3.0 (미니앱) 변경점
   · 드라이브에서 원본을 지워도 내려받은 사본이 있으면 목록에 계속 남는다(사본 보관중 표시).
   · 목록 카드마다 지우기(휴지통) 버튼 — 인앱 확인창 뒤 api/delete 로 목록에서만 정리한다.
   v1.2.0 (미니앱) 변경점
   · 백엔드(app.py)가 있으면 구글 드라이브 '가설동' 폴더를 직접 읽는다
     (api/files · api/file). Apps Script 주소 없이 열자마자 목록이 뜬다.
   · window.prompt 대신 앱 안 시트로 이름을 받는다.
   · 공유는 <a download> + blob 클릭으로 폰 공유 시트를 연다.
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
    mode: '',            // 'mini' | 'apps' | ''
    sections: [],        // 여러 사람분 양식(DB 4쪽) — [{name, minor, page}]
    printedDate: '',     // 서류에 인쇄된 작성일
    srcBytes: null,
    fileName: '',
    pageCount: 0,
    name: '',
    nameFill: false,     // 양식 성명란이 비어 있어 고객명을 직접 찍어야 하는지
    fax: DEFAULT_FAX,
    boxes: {},
    date: Core.todayParts(),
    dateOn: true,
    sig: { signer: null, guardian1: null, guardian2: null },
    usingName: { signer: false, guardian1: false, guardian2: false },
    gname: { guardian1: '' },
    guardian: false,
    insurer: '',         // 'kb' | 'meritz' | 'samsung' | 'hyundai' | ''
    insurerLabel: '',
    insurerGuess: false, // 회사 폴더가 아니라 파일명/기본값으로 짐작한 것
    unsupported: false,  // 좌표가 없는 회사 — 자동 기입하지 않는다
    filter: '',          // 목록 회사 필터 ('' = 전체)
    insurerTabs: [],     // [{key,label,count}]
    folderName: '',      // Apps Script 가 알려 준 최상위 폴더 이름(보통 '가설동')
    listNote: '',        // 서버가 준 안내문 — 빈 폴더·설치 안내 등
    blob: null,
    blobKey: '',
    folderUrl: '',
    folderFiles: [],
    showSent: false,
    fileId: '',
    loading: false
  };
  function resetBoxes() {
    var f = Core.formOf(state.insurer) || Core.FORMS[Core.DEFAULT_FORM];
    state.boxes = {};
    (f.boxes || []).forEach(function (b) { state.boxes[b.id] = true; });
    /* 4쪽 합본이면 두 번째 사람 몫 네모도 함께 켠다 */
    if (state.sections && state.sections.length > 1) {
      (Core.FORMS.db.boxes || []).forEach(function (b) { state.boxes[b.id] = true; });
    }
  }
  state.insurer = Core.DEFAULT_FORM;
  state.insurerLabel = Core.formLabel(state.insurer);
  resetBoxes();

  var fontBytesCache = null;
  var previewUrl = null;
  var shareUrl = null;
  var lastSavedKey = '';   /* 이미 기기에 저장해 둔 완성본(stateKey) — 두 번 저장하지 않는다 */
  var prebuildTimer = null;
  var askCb = null;
  var confirmCb = null;
  /* 공유 앵커를 화면 밖에만 붙여 두는 스타일(평소 숨김 — 자동 클릭용) */
  var SHARE_PARKED = 'margin-top:12px;position:absolute;left:-9999px;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;';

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
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- 앱 안 이름 입력 시트 ---------------- */
  function askText(title, sub, placeholder, value, cb) {
    $('#askTitle').textContent = title;
    $('#askSub').textContent = sub;
    $('#askInput').placeholder = placeholder || '';
    $('#askInput').value = value || '';
    askCb = cb;
    $('#sheetAsk').classList.add('show');
    setTimeout(function () { try { $('#askInput').focus(); } catch (e) { } }, 90);
  }
  function closeAsk() { $('#sheetAsk').classList.remove('show'); askCb = null; }

  /* ---------------- 앱 안 확인창 (window.confirm 대신) ---------------- */
  function askConfirm(title, sub, okText, cb) {
    $('#confirmTitle').textContent = title;
    $('#confirmSub').textContent = sub || '';
    $('#confirmOk').textContent = okText || '지우기';
    confirmCb = cb;
    $('#sheetConfirm').classList.add('show');
  }
  function closeConfirm() { $('#sheetConfirm').classList.remove('show'); confirmCb = null; }

  /* ---------------- 화면 전환 ---------------- */
  function showFiles() {
    show($('#cardFiles'), true);
    show($('#cardWrite'), false);
    show($('#bottomBar'), false);
    show($('#btnTopBack'), false);
  }
  function showWrite() {
    show($('#cardFiles'), false);
    show($('#cardWrite'), true);
    show($('#bottomBar'), true);
    show($('#btnTopBack'), true);
    try { window.scrollTo(0, 0); } catch (e) { }
    try {
      if (!history.state || history.state.view !== 'write') {
        history.pushState({ view: 'write' }, '');
      }
    } catch (e) { }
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
    changed();
    updateFactDate();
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
      ctx.lineWidth = (key === 'guardian1' ? 5.8 : 3.2) * dpr;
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
      ctx.beginPath(); ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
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
        state.sig[key] = null;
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
      if (maxX < 0) { state.sig[key] = null; changed(); return; }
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
      changed();
    }

    function clear() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      state.sig[key] = null;
      state.usingName[key] = false;
      canvas.classList.remove('signed');
      if (hint) hint.style.display = '';
      changed();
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
      state.sig[key] = textToPngDataUrl(text);
      state.usingName[key] = true;
      if (hint) hint.style.display = 'none';
      canvas.classList.add('signed');
      changed();
    }

    resize();
    return { resize: resize, clear: clear, previewName: previewName, key: key };
  }

  function textToPngDataUrl(text, opts) {
    var t = String(text || '').trim();
    if (!t) return null;
    opts = opts || {};
    var weight = opts.weight || '500';
    var color = opts.color || '#12233a';
    var c = document.createElement('canvas');
    var fontPx = 64;
    c.width = Math.max(240, t.length * fontPx + 80);
    c.height = 140;
    var g = c.getContext('2d');
    g.fillStyle = color;
    g.font = weight + ' ' + fontPx + 'px "Noto Sans KR",-apple-system,"Malgun Gothic",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, c.width / 2, c.height / 2);
    var img = g.getImageData(0, 0, c.width, c.height);
    var d = img.data;
    var minX = c.width, minY = c.height, maxX = -1, maxY = -1;
    for (var y = 0; y < c.height; y++) {
      for (var x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 12) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    var pad = 8;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(c.width - 1, maxX + pad); maxY = Math.min(c.height - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  }

  var pads = {};

  /* ---------------- 미성년 자녀 서명 패드 ----------------
     한 파일에 사람이 둘이면(DB 4쪽 합본) 서명표도 둘이다. 성인(법정대리인) 서명은 위
     '동의자 서명' 패드를 그대로 쓰고, 미성년 자녀마다 자기 손글씨 패드를 하나씩 더 만든다.
     자녀 패드에 쓴 서명은 그 자녀의 동의자 '서명 또는 날인' 칸으로 들어간다.
     패드 키는 'minor<칸 번호>' 이다(state.sig · state.usingName 도 같은 키를 쓴다). */
  function minorKey(i) { return 'minor' + i; }

  function minorSections() {
    var out = [];
    (state.sections || []).forEach(function (sec, i) { if (sec.minor) out.push({ sec: sec, i: i }); });
    return out;
  }

  function resetSignState() {
    state.sig = { signer: null, guardian1: null, guardian2: null };
    state.usingName = { signer: false, guardian1: false, guardian2: false };
    state.gname = { guardian1: '' };
  }

  function resetMinorPads() {
    Object.keys(pads).forEach(function (k) { if (k.indexOf('minor') === 0) delete pads[k]; });
    var wrap = $('#minorPads');
    if (wrap) wrap.innerHTML = '';
  }

  function setMinorLabel(i, name) {
    var key = minorKey(i);
    var el = document.querySelector('[data-who="' + key + '"]');
    if (el) el.innerHTML = '피보험자(미성년) 서명 <small>— ' + escapeHtml(name || '이름 없음') + '</small>';
    var hint = document.querySelector('[data-hint="' + key + '"]');
    if (hint) hint.textContent = name ? name + ' 님이 직접 서명' : '미성년 자녀가 직접 서명';
  }

  function renderMinorPads() {
    var wrap = $('#minorPads');
    if (!wrap) return;
    var list = minorSections();
    resetMinorPads();
    show(wrap, list.length > 0);
    list.forEach(function (item) {
      var key = minorKey(item.i);
      var box = document.createElement('div');
      box.className = 'padwrap';
      box.innerHTML =
        '<div class="padtop">' +
          '<div class="who" data-who="' + key + '"></div>' +
          '<div class="btns">' +
            '<button type="button" class="linkbtn" data-act="name">이름으로 대신</button>' +
            '<button type="button" class="linkbtn" data-act="clear">지우기</button>' +
          '</div>' +
        '</div>' +
        '<div class="padbox">' +
          '<canvas class="pad" aria-label="피보험자(미성년) 서명 입력란"></canvas>' +
          '<div class="padhint" data-hint="' + key + '"></div>' +
        '</div>';
      wrap.appendChild(box);
      var pad = createPad(box.querySelector('canvas'), box.querySelector('.padhint'), key);
      pads[key] = pad;
      setMinorLabel(item.i, item.sec.name);
      box.querySelector('[data-act="name"]').addEventListener('click', function () { useMinorName(item); });
      box.querySelector('[data-act="clear"]').addEventListener('click', function () { pad.clear(); });
    });
  }

  function useMinorName(item) {
    var key = minorKey(item.i);
    function apply(v) {
      var nm = String(v || '').trim();
      if (!nm) return;
      item.sec.name = nm;
      var inp = document.querySelector('#peopleList .prow[data-idx="' + item.i + '"] .pname');
      if (inp) inp.value = nm;
      setMinorLabel(item.i, nm);
      state.usingName[key] = true;
      state.sig[key] = null;
      state.blobKey = '';
      if (pads[key]) pads[key].previewName(nm);
      toast('이름으로 서명합니다: ' + nm, 2200);
    }
    var nm = (item.sec.name || '').trim();
    if (nm) { apply(nm); return; }
    askText('피보험자(미성년) 이름', '자녀 이름을 적어 주세요. 그 이름이 자녀 서명 칸에 들어갑니다.', '예: 김민준', '', apply);
  }

  /* 서명 패드 머리말 — 성인/법정대리인/자녀를 이름으로 구분해 보여 준다 */
  function updateWhoLabels() {
    var multi = (state.sections || []).length > 1;
    var who = $('#signerWho');
    if (who) {
      if (multi) {
        who.innerHTML = '법정대리인(동의자) 서명' +
          (state.name ? ' <small>— ' + escapeHtml(state.name) + '</small>' : ' <small>법정대리인·동의자 공통</small>');
      } else if (state.guardian && state.name) {
        who.innerHTML = '피보험자(미성년) 서명 <small>— ' + escapeHtml(state.name) + '</small>';
      } else {
        who.innerHTML = '동의자 서명 <small>서명(인)</small>';
      }
    }
    var gw = $('#guardianWho');
    if (gw) {
      var g = (state.gname.guardian1 || '').trim();
      gw.innerHTML = '법정대리인 서명' + (g ? ' <small>— ' + escapeHtml(g) + '</small>' : ' <small>(인)</small>');
    }
  }

  /* ---------------- 완성본 미리 만들기 ----------------
     공유 버튼을 누른 그 순간에 <a download> 를 눌러야 폰 공유 시트가 열린다.
     그래서 서명·날짜가 바뀌면 조용히 PDF 를 만들어 두고 href 에 걸어 둔다. */
  function changed() {
    state.blob = null;
    state.blobKey = '';
    schedulePrebuild();
  }
  function schedulePrebuild() {
    clearTimeout(prebuildTimer);
    prebuildTimer = setTimeout(function () {
      if (!state.srcBytes) return;
      buildBlob().then(function (blob) { setShareAnchor(blob); }).catch(function () { });
    }, 650);
  }
  function setShareAnchor(blob) {
    var a = $('#shareAnchor');
    if (!a) return;
    if (shareUrl) { try { URL.revokeObjectURL(shareUrl); } catch (e) { } }
    shareUrl = URL.createObjectURL(blob);
    a.href = shareUrl;
    a.download = pdfFileName();
    /* 버튼은 화면에 띄우지 않고 화면 밖에만 붙여 둔다 — 공유 시트를 여는 자동 클릭용.
       (아래 📠 공유(모바일팩스) 와 겹쳐 보여 헷갈린다는 2026-12-07 지시) */
    a.classList.remove('hidden');
    a.style.cssText = SHARE_PARKED;
  }

  /* 자동 클릭이 막혔을 때만 버튼을 드러내 손으로 누르게 한다 */
  function revealShareAnchor(msg) {
    var a = $('#shareAnchor');
    if (!a) return;
    a.style.cssText = 'margin-top:12px;';
    show(a, true);
    if (msg) toast(msg, 5200);
  }

  function openShareSheet(blob, opts) {
    opts = opts || {};
    setShareAnchor(blob);
    var a = $('#shareAnchor');
    var ok = true;
    try { a.click(); } catch (e) { ok = false; }
    if (!ok || opts.fallback) {
      revealShareAnchor('공유 창이 자동으로 열리지 않았습니다 — 주황색 ‘모바일팩스로 보내기’ 버튼을 눌러 주세요.');
    }
    return ok;
  }

  /* ---------------- PDF 불러오기 ---------------- */
  /* 회사 정하기: 회사 폴더에서 온 서류는 폴더가 정답, 루트/직접 선택은 PDF 글자로 확인 */
  function resolveInsurer(info, opts) {
    var detected = (info && info.insurer) || '';
    var fromOpt = String((opts && opts.insurer) || '').toLowerCase();
    var guess = !!(opts && opts.insurerGuess);
    if (fromOpt && !guess) return { key: fromOpt, guess: false };
    if (detected) return { key: detected, guess: false };
    if (fromOpt) return { key: fromOpt, guess: true };
    return { key: Core.DEFAULT_FORM, guess: true, unknown: true };
  }

  function setInsurer(key) {
    state.insurer = key || '';
    state.insurerLabel = Core.formLabel(state.insurer) || '';
    var form = Core.formOf(state.insurer);
    state.unsupported = !form;
    if (form) resetBoxes();
    var mark = $('#brandMark');
    if (mark) mark.textContent = form ? form.label : (state.insurerLabel || '4사');
  }

  function showUnsupported() {
    var label = state.insurerLabel || '이 회사';
    $('#unsupportedText').innerHTML = '<b>' + escapeHtml(label) + '</b> 양식은 아직 자동 기입(동의함 체크·날짜·서명)을 준비하지 못했습니다.' +
      '<br>드라이브 원본을 열어 직접 작성해 주시고, 필요하면 앱 담당자에게 이 양식 추가를 요청해 주세요.';
    show($('#unsupportedBox'), true);
    show($('#writeTools'), false);
    show($('#bottomBar'), false);
  }

  async function loadPdfBytes(bytes, fileName, opts) {
    opts = opts || {};
    if (!bytes || bytes.length < 1000) { toast('PDF 파일이 비어 있습니다.'); return; }
    var head = String.fromCharCode.apply(null, bytes.subarray(0, 5));
    if (head !== '%PDF-') { toast('PDF 파일이 아닙니다. 파일을 확인해 주세요.'); return; }
    state.srcBytes = bytes;
    state.fileName = fileName || '가설동 동의서.pdf';
    state.fileId = (opts.fileId || '').trim();
    state.blob = null; state.blobKey = '';
    var info = { name: '', fax: '', text: '', insurer: '' };
    try { info = await Core.extractInfo(bytes); } catch (e) { /* 추출 실패해도 진행 */ }

    /* 회사 · 쪽수 */
    var who = resolveInsurer(info, opts);
    setInsurer(who.key);
    state.insurerGuess = who.guess;
    if (state.unsupported && !state.insurerLabel) state.insurerLabel = '알 수 없는';
    var form0 = Core.formOf(state.insurer);

    var pages = 0;
    try {
      var doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      pages = doc.getPageCount();
    } catch (e) { pages = 3; }
    state.pageCount = pages;

    /* 사람 목록 — DB손보 4쪽은 두 사람분 합본이라 서명표가 2쪽·4쪽에 하나씩 있다.
       이름은 PDF의 '○○고객님 (미성년)' 줄에서, 없으면 파일명에서 가져온다. */
    var ppl = (info.people || []).slice();
    var fileNameNames = (String(state.fileName || '').replace(/\.pdf$/i, '').match(/[가-힣]{2,5}/g) || []);
    state.sections = [];
    if (form0 && form0.sections && pages >= 4) {
      var nSec = Math.min(2, form0.sections.length);
      for (var si = 0; si < nSec; si++) {
        var pr = ppl[si] || {};
        state.sections.push({
          name: pr.name || fileNameNames[si] || '',
          minor: !!pr.minor,
          page: form0.sections[si].page
        });
      }
    }
    var adultSec = state.sections.filter(function (s) { return !s.minor && s.name; })[0];
    state.name = (adultSec && adultSec.name) || info.name || Core.nameFromFileName(state.fileName) || '';
    var nameInText = !!(state.name && info.text && info.text.indexOf(state.name) >= 0);
    var alwaysName = !!(form0 && form0.sign && form0.sign.signer && form0.sign.signer.nameBox && form0.sign.signer.nameBox.alwaysFill);
    /* 이름을 찍을 성명칸을 아는 양식(KB/삼성)에서 고객명을 자동 기입한다 */
    state.nameFill = state.sections.length > 1 ? false
      : (alwaysName ? !!state.name : (!!(form0 && form0.nameFill) && !info.name && !!state.name && !nameInText));
    state.fax = info.fax || (form0 && form0.fax) || localStorage.getItem(LS_FAX) || DEFAULT_FAX;
    state.printedDate = info.printedDate || '';
    state.date = Core.todayParts();
    state.dateOn = !!(form0 && form0.date);
    syncDateInputs();
    if ($('#dateBox')) show($('#dateBox'), state.dateOn);
    if ($('#dateNote')) {
      show($('#dateNote'), !state.dateOn);
      if (!state.dateOn) $('#dateNote').textContent = '작성일은 서류에 인쇄돼 있습니다' + (state.printedDate ? ' — ' + state.printedDate : '') + '.';
    }

    $('#loadedName').textContent = state.fileName;
    var form = Core.formOf(state.insurer);
    var nameShow = state.sections.length > 1
      ? state.sections.map(function (s) { return s.name || '?'; }).join(', ')
      : state.name;
    var meta = [state.insurerLabel, nameShow, pages + '쪽'].filter(Boolean).join(' · ');
    if (isSent({ id: state.fileId, name: state.fileName })) meta += ' · 발송 완료';
    $('#loadedMeta').textContent = meta;
    $('#factName').textContent = nameShow || '(자동 추출 실패 — 이름으로 서명할 때 직접 입력)';
    var factIns = $('#factInsurer');
    if (factIns) factIns.textContent = (state.insurerLabel || '확인 안 됨') + (state.insurerGuess ? ' (짐작)' : '');
    updateFactDate();
    show($('#cardFiles'), false);
    show($('#cardWrite'), true);
    show($('#bottomBar'), !state.unsupported);
    show($('#writeTools'), !state.unsupported);
    show($('#unsupportedBox'), false);
    $('#inFax').value = state.fax;
    updateFaxShow();
    show($('#shareAnchor'), false);
    hideSendPanel();
    lastSavedKey = '';
    show($('#previewBox'), false);
    show($('#previewHint'), false);
    /* 서명 패드는 새 서류를 열 때마다 비운다(다른 사람 서류에 앞사람 서명이 남지 않게) */
    resetSignState();
    if ($('#inG1Name')) $('#inG1Name').value = '';
    Object.keys(pads).forEach(function (k) { pads[k].clear(); });
    state.date = Core.todayParts();
    syncDateInputs();
    updateFactDate();
    /* 여러 사람분이면 법정대리인 토글은 쓰지 않는다(사람 칸에서 자동 처리) */
    var multi = state.sections.length > 1;
    if ($('#guardianToggle')) show($('#guardianToggle'), !multi && !state.unsupported);
    if (multi) {
      state.guardian = false;
      if ($('#chkGuardian')) $('#chkGuardian').checked = false;
      show($('#guardianPanel'), false);
    }

    if (state.unsupported) {
      showUnsupported();
    } else if (form.pageOptions) {
      if (form.pageOptions.indexOf(pages) < 0) {
        toast(state.insurerLabel + ' 동의서는 ' + form.pageOptions.join('쪽·') + '쪽짜리입니다. (' + pages + '쪽)', 4000);
      }
    } else if (pages < form.pages) {
      toast(state.insurerLabel + ' 동의서 ' + form.pages + '쪽짜리가 아닌 것 같습니다. 그래도 아래 칸 기준으로 채웁니다.', 3600);
    } else if (pages > form.pages) {
      toast('여러 명 합본입니다 — 앞 ' + form.pages + '쪽(첫 번째 분)만 채웁니다. 나머지는 한 명씩 따로 열어 주세요.', 4600);
    } else if (who.unknown) {
      toast('회사를 확인하지 못했습니다 — KB 양식 기준으로 채웁니다. 미리보기로 확인하세요.', 4200);
    }
    renderPeople();
    /* 첫 화면 목록의 회사 배지가 틀렸으면 바로잡아 둔다 */
    if (!state.insurerGuess && state.fileId) tagInsurer(state.fileId, state.insurer);

    /* 서명 패드는 화면에 나타난 뒤 크기를 잡는다 */
    setTimeout(function () { Object.keys(pads).forEach(function (k) { pads[k].resize(); }); }, 60);
    if (!opts.silent) $('#cardWrite').scrollIntoView({ behavior: 'smooth', block: 'start' });
    schedulePrebuild();
  }

  function updateFactDate() {
    var d = state.date || {};
    var el = $('#factDate');
    if (!el) return;
    var form = Core.formOf(state.insurer);
    if (form && !form.date) {
      el.textContent = '서류에 인쇄된 날짜' + (state.printedDate ? ' (' + state.printedDate + ')' : '');
      return;
    }
    el.textContent = (d.year && d.month && d.day)
      ? '20' + d.year + '년 ' + Number(d.month) + '월 ' + Number(d.day) + '일 (자동 기입)'
      : '(날짜 미기입)';
  }

  /* ---------- 여러 사람분(DB 4쪽) — 사람 칸 ---------- */
  function mainSectionIndex() {
    var list = state.sections || [];
    for (var i = 0; i < list.length; i++) if (!list[i].minor && list[i].name) return i;
    return 0;
  }

  function renderPeople() {
    var box = $('#peopleBox'), list = $('#peopleList');
    if (!box || !list) return;
    var on = (state.sections || []).length > 1;
    show(box, on);
    list.innerHTML = '';
    if (on) {
      var mainIdx = mainSectionIndex();
      state.sections.forEach(function (sec, i) {
        var row = document.createElement('div');
        row.className = 'prow';
        row.setAttribute('data-idx', String(i));
        var pages = sec.page === 3 ? '3·4쪽' : '1·2쪽';
        row.innerHTML =
          '<span class="pg">' + pages + '</span>' +
          '<input class="pname" type="text" autocomplete="off" value="' + escapeHtml(sec.name) + '" placeholder="이름" />' +
          (sec.minor ? '<span class="ptag">미성년</span>' : '') +
          (sec.minor && state.name ? '<span class="pguard">법정대리인 ' + escapeHtml(state.name) + '</span>' : '');
        var inp = row.querySelector('.pname');
        inp.addEventListener('input', function () {
          sec.name = (inp.value || '').trim();
          if (i === mainIdx) {
            state.name = sec.name;
            updateWhoLabels();
          }
          if (state.usingName.signer && state.name) pads.signer.previewName(state.name);
          if (sec.minor) {
            setMinorLabel(i, sec.name);
            var mk = minorKey(i);
            if (state.usingName[mk] && sec.name && pads[mk]) pads[mk].previewName(sec.name);
          }
          state.blobKey = '';
          schedulePrebuild();
        });
        list.appendChild(row);
      });
    }
    updateWhoLabels();
    renderMinorPads();
    var note = $('#peopleNote');
    if (note && on) {
      var hasMinor = state.sections.some(function (s) { return s.minor; });
      note.textContent = hasMinor
        ? '자녀 패드에 쓴 서명은 자녀의 동의자 칸으로, 성인 서명은 법정대리인 칸(자녀분)과 동의자 칸(성인분)으로 들어갑니다. 자녀 패드를 비워두면 그 칸에 자녀 이름이 들어갑니다.'
        : '두 사람분이 한 파일에 있습니다. 서명은 ' + (state.sections[mainSectionIndex()] ? state.sections[mainSectionIndex()].name : '') + ' 님 칸에만 들어가니, 각자 서명이 필요하면 미리보기로 확인하세요.';
    }
  }

  /* DB손보 4쪽은 두 사람분 — 서명표마다 이름·서명을 따로 넣는다.
     미성년 자녀분은 자녀 패드의 손글씨가 동의자 칸으로 가고, 패드를 비우면
     지금처럼 nameInSignCell 폴백으로 자녀 이름이 동의자 칸에 들어간다. */
  function sectionMarks() {
    var out = [];
    var sig = state.sig.signer;
    var sigIsName = !!state.usingName.signer;
    if (!sig && sigIsName && state.name) sig = textToPngDataUrl(state.name);
    var guardianName = (state.name || '').trim();
    (state.sections || []).forEach(function (sec, si) {
      var m = {};
      var nm = (sec.name || '').trim();
      if (nm) m.signer = { nameText: nm };
      if (sec.minor) {
        var childKey = minorKey(si);
        var childSig = state.sig[childKey];
        var childIsName = !!state.usingName[childKey];
        if (!childSig && childIsName && nm) childSig = textToPngDataUrl(nm);
        if (childSig) {
          m.signer = m.signer || {};
          m.signer.dataUrl = childSig;
          m.signer.isNameSig = childIsName;
        }
        if (guardianName) {
          m.guardian1 = { nameText: guardianName };
          if (sig) { m.guardian1.dataUrl = sig; m.guardian1.isNameSig = sigIsName; }
        }
      } else if (nm && state.name && nm === state.name) {
        if (sig) { m.signer.dataUrl = sig; m.signer.isNameSig = sigIsName; }
      }
      out.push(m);
    });
    return out;
  }

  /* 목록 배지 교정 — 처음 연 서류의 회사를 기억해 둔다 */
  function tagInsurer(id, insurer) {
    if (!id || !insurer || state.mode !== 'mini') return;
    try {
      fetch('api/insurer', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ id: id, insurer: insurer })
      }).catch(function () { });
    } catch (e) { }
  }

  function clearFile() {
    state.srcBytes = null; state.fileName = ''; state.blob = null; state.blobKey = ''; state.fileId = '';
    state.sections = []; state.printedDate = '';
    hideSendPanel();
    lastSavedKey = '';
    renderPeople();
    if ($('#dateBox')) show($('#dateBox'), true);
    if ($('#dateNote')) show($('#dateNote'), false);
    resetSignState();
    state.guardian = false;
    state.nameFill = false;
    setInsurer(Core.DEFAULT_FORM);
    if ($('#chkGuardian')) $('#chkGuardian').checked = false;
    show($('#guardianPanel'), false);
    show($('#unsupportedBox'), false);
    show($('#writeTools'), true);
    if ($('#inG1Name')) $('#inG1Name').value = '';
    show($('#previewBox'), false);
    show($('#previewHint'), false);
    show($('#shareAnchor'), false);
    Object.keys(pads).forEach(function (k) { pads[k].clear(); });
    $('#fileInput').value = '';
    showFiles();
    refreshList();
    try { window.scrollTo(0, 0); } catch (e) { }
  }

  /* ---------------- PDF 만들기 ---------------- */
  function marksFor() {
    var marks = {};
    if (state.sig.signer) marks.signer = { dataUrl: state.sig.signer, isNameSig: !!state.usingName.signer };
    else if (state.usingName.signer && state.name) {
      var sd = textToPngDataUrl(state.name);
      marks.signer = sd ? { dataUrl: sd, isNameSig: true } : { text: state.name };
    }
    if (state.guardian) {
      var gname = (state.gname.guardian1 || '').trim();
      var mk = {};
      if (state.sig.guardian1) mk.dataUrl = state.sig.guardian1, mk.isNameSig = !!state.usingName.guardian1; // 손글씨 또는 이름 PNG
      else if (gname) {
        var gd = textToPngDataUrl(gname);
        if (gd) { mk.dataUrl = gd; mk.isNameSig = true; }
        else mk.text = gname;
      }
      if (gname) {
        var nd = textToPngDataUrl(gname, { weight: '400', color: '#1a222d' });
        if (nd) mk.nameDataUrl = nd;
        else mk.nameText = gname;
      }
      if (mk.dataUrl || mk.text || mk.nameDataUrl || mk.nameText) marks.guardian1 = mk;
    }
    return marks;
  }

  function stateKey() {
    return JSON.stringify({
      b: state.boxes, d: state.dateOn ? state.date : null, ins: state.insurer, nf: state.nameFill ? state.name : '',
      p: (state.sections || []).map(function (s) { return s.name + (s.minor ? '*' : ''); }),
      s: { signer: state.sig.signer ? state.sig.signer.length : 0, guardian1: state.guardian && state.sig.guardian1 ? state.sig.guardian1.length : 0, guardian2: state.guardian && state.sig.guardian2 ? state.sig.guardian2.length : 0 },
      mi: (state.sections || []).map(function (sec, i) {
        var k = minorKey(i);
        return state.sig[k] ? state.sig[k].length + (state.usingName[k] ? 'n' : '') : '';
      }),
      n: state.usingName, gn: state.gname, g: state.guardian, f: state.fileName
    });
  }

  async function loadFontViaApi() {
    toast('이름 서명용 글꼴을 준비하는 중…', 4000);
    var meta = await apiJson('api/font', 30000);
    if (!meta || meta.ok !== true) throw new Error('한글 폰트를 받지 못했습니다.');
    var size = Number(meta.size || 0), chunk = Number(meta.chunk || 0), parts = Number(meta.parts || 1);
    if (!size || !chunk) throw new Error('한글 폰트를 받지 못했습니다.');
    var out = new Uint8Array(size);
    for (var k = 0; k < parts; k++) {
      var d = await apiJson('api/font?part=' + k, 30000);
      if (!d || d.ok !== true || !d.data) throw new Error('한글 폰트를 받지 못했습니다.');
      out.set(base64ToBytes(d.data), k * chunk);
    }
    return out;
  }

  async function getFontBytes() {
    if (fontBytesCache) return fontBytesCache;
    // 1) 폴더 안 파일을 그대로 (브라우저로 열었을 때)
    try {
      var res = await fetch('assets/NanumGothic.ttf', { cache: 'force-cache' });
      if (res && res.ok) {
        var b = new Uint8Array(await res.arrayBuffer());
        if (b.length > 1000) { fontBytesCache = b; return b; }
      }
    } catch (e) { /* 미니앱은 폴더 파일 fetch 가 막혀 있을 수 있다 */ }
    // 2) 백엔드에서 조각으로
    if (state.mode === 'mini') {
      fontBytesCache = await loadFontViaApi();
      return fontBytesCache;
    }
    throw new Error('한글 폰트를 불러오지 못했습니다.');
  }

  async function buildBlob(force) {
    if (!state.srcBytes) throw new Error('동의서 PDF를 먼저 불러오세요.');
    if (state.unsupported) throw new Error((state.insurerLabel || '이 회사') + ' 양식은 아직 자동 기입을 지원하지 않습니다.');
    var key = stateKey();
    if (!force && state.blob && state.blobKey === key) return state.blob;
    var multi = state.sections.length > 1;
    var formNow = Core.formOf(state.insurer);
    var marks = marksFor();
    var sections = (formNow && formNow.sections && state.sections.length > 1) ? sectionMarks() : null;
    var nameDataUrl = (!multi && state.nameFill && state.name) ? textToPngDataUrl(state.name, { weight: '400', color: '#1a222d' }) : '';
    var fontBytes = null;
    var needText = multi || Object.keys(marks).some(function (k) { return marks[k].text; }) || (state.nameFill && !nameDataUrl);
    if (needText) fontBytes = await getFontBytes();
    var out = await Core.buildPdf({
      PDFLib: window.PDFLib,
      fontkit: window.fontkit,
      srcBytes: state.srcBytes,
      fontBytes: fontBytes,
      form: state.insurer || Core.DEFAULT_FORM,
      boxes: state.boxes,
      date: state.dateOn ? state.date : null,
      nameText: (!multi && state.nameFill) ? state.name : '',
      nameDataUrl: nameDataUrl,
      marks: marks,
      sections: sections
    });
    state.blob = new Blob([out], { type: 'application/pdf' });
    state.blobKey = key;
    return state.blob;
  }

  function pdfFileName() {
    var who = state.name || '동의서';
    var d = state.dateOn ? String(state.date.year) + state.date.month + state.date.day : 'today';
    var lab = state.insurerLabel || '';
    return (lab ? lab + '_' : '') + '가설동_' + who + '_20' + d + '.pdf';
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
    if (b) { b.disabled = !!on; }
    if (m) m.disabled = !!on;
    if (b) {
      if (on) { b.dataset.html = b.innerHTML; b.innerHTML = '만드는 중…'; }
      else if (b.dataset.html) { b.innerHTML = b.dataset.html; }
    }
  }

  /* ---------------- 공유(모바일팩스) ----------------
     웹(깃허브 페이지 + Apps Script) 버전은 미니앱과 달리 <a download> 로 공유 시트를
     열 수 없다(브라우저마다 다르게 동작). 그래서 navigator.share 를 쓴다.
     지켜야 할 두 가지:
       · 누른 그 순간(클릭 제스처)에 바로 navigator.share 를 불러야 한다.
         PDF 를 그제서야 만들면(await) 제스처가 만료돼 NotAllowedError 가 난다
         — 그래서 미리 만들어 둔 state.blob 을 그대로 쓴다.
       · '발송 완료' 표시는 공유 창이 실제로 성공(resolve)했을 때만 한다.
         취소(AbortError)는 토스트만, 차단·미지원이면 PDF를 저장하고 안내 패널에서
         고르게 한다(자동으로 완료 처리하거나 화면을 닫지 않는다). */
  function isInAppBrowser() {
    var ua = navigator.userAgent || '';
    return /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i.test(ua);
  }
  function makePdfFile(blob) {
    try { return new File([blob], pdfFileName(), { type: 'application/pdf' }); }
    catch (e) { return null; }
  }
  function canNativeShare(file) {
    try {
      if (!navigator.share) return false;
      if (navigator.canShare) return !!navigator.canShare({ files: [file] });
      return true;
    } catch (e) { return false; }
  }

  /* 지금 이 순간에 navigator.share 를 부른다(제스처 유지). 불렀으면 true.
     성공/취소/차단은 아래 onShareDone·onShareFailed 가 이어서 처리한다. */
  function startNativeShare(blob, opts) {
    opts = opts || {};
    if (!blob) return false;
    var file = makePdfFile(blob);
    if (!file || !canNativeShare(file)) return false;
    var p;
    try {
      p = navigator.share({ files: [file], title: pdfFileName() });
    } catch (e) {          // 구형 브라우저는 던진다 — 저장 안내로 넘긴다
      onShareFailed(e, blob, opts);
      return true;
    }
    /* 공유 시트를 여는 데 성공했으므로, 이 자리에서 팩스번호를 복사해 둔다
       (아직 손짓이 살아 있다. 실패해도 상관없다 — 화면에 번호가 있다) */
    copyFaxQuiet();
    busy(true);
    Promise.resolve(p).then(function () {
      busy(false);
      onShareDone();
    }, function (e) {
      busy(false);
      onShareFailed(e, blob, opts);
    });
    return true;
  }

  function copyFaxQuiet() {
    var fax = (state.fax || '').trim();
    if (!fax) return;
    try { copyText(fax); } catch (e) { }
  }

  /* 공유 창이 실제로 넘어갔다(resolve) — 이때만 발송 완료 */
  function onShareDone() {
    hideSendPanel();
    markCurrentSent('공유 창으로 PDF를 넘겼습니다 — 목록에서 숨겼습니다.');
    setTimeout(clearFile, 900);
  }

  /* 공유가 취소됐거나 막혔다 */
  function onShareFailed(e, blob, opts) {
    var name = (e && e.name) || '';
    if (name === 'AbortError') {
      /* 사용자가 공유 창을 닫고 취소 — 저장도, 발송완료도, 화면 닫기도 없다 */
      toast('공유를 취소했습니다. 다시 보내려면 📠 공유(모바일팩스)를 눌러 주세요.', 3600);
      return;
    }
    /* NotAllowedError(손짓 만료·브라우저 차단)·TypeError 등 → 기기에 저장하고 안내 */
    if (!opts.downloaded) saveOnce(blob);
    showSendPanel('blocked');
  }

  /* 이 완성본을 아직 저장하지 않았을 때만 저장한다 */
  function saveOnce(blob) {
    var key = stateKey();
    if (lastSavedKey === key) return;
    downloadBlob(blob);
    lastSavedKey = key;
  }

  /* 공유를 못 여는 브라우저 — 저장 + 안내 패널(발송완료 표시는 사용자가 누를 때만) */
  async function saveAndGuide(blob) {
    var fax = (state.fax || '').trim();
    var copied = false;
    if (fax) { try { copied = !!(await copyText(fax)); } catch (e) { copied = false; } }
    saveOnce(blob);
    showSendPanel('noapp', { copied: copied });
  }

  /* 보내기 결과 안내 패널 */
  function showSendPanel(kind, opts) {
    opts = opts || {};
    var el = $('#sendPanel');
    if (!el) return;
    var fax = (state.fax || '').trim() || DEFAULT_FAX;
    var fname = escapeHtml(pdfFileName());
    if ($('#sendPanelFax')) $('#sendPanelFax').textContent = fax;
    if ($('#sendPanelTitle')) {
      $('#sendPanelTitle').textContent = kind === 'blocked'
        ? '공유 창이 막혔습니다 — PDF는 기기에 저장했습니다'
        : 'PDF를 이 기기에 저장했습니다';
    }
    if ($('#sendPanelBody')) {
      $('#sendPanelBody').innerHTML =
        (kind === 'blocked'
          ? '브라우저가 공유 창을 막았습니다. 완성본은 <b>이 기기에 저장</b>해 두었습니다.<br>'
          : '이 브라우저에서는 공유 창을 바로 열 수 없습니다. 완성본은 <b>이 기기에 저장</b>해 두었습니다.<br>') +
        '모바일팩스 앱에서 방금 저장한 파일(<b>' + fname + '</b>)을 골라 보내세요. ' +
        '수신번호는 ' + (opts.copied
          ? '<b>복사해 두었습니다</b> — 번호칸에 붙여넣기.'
          : '아래 번호를 눌러 <b>복사</b>하거나 직접 입력하세요.');
    }
    var iab = $('#sendPanelIab');
    if (iab) {
      var inApp = isInAppBrowser();
      show(iab, inApp);
      if (inApp) {
        iab.innerHTML = '카톡·네이버 등 <b>앱 안 브라우저</b>에서는 공유가 막힐 수 있습니다. ' +
          '오른쪽 위/아래 메뉴에서 <b>다른 브라우저(Chrome·Safari)로 열기</b>를 눌러 다시 시도해 주세요.';
      }
    }
    show(el, true);
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
  }
  function hideSendPanel() {
    var el = $('#sendPanel');
    if (el) show(el, false);
  }

  /* 안내 패널의 '📤 공유 창 다시 열기' — 이번엔 손짓이 살아 있는 채로 부른다 */
  async function reShareFromPanel() {
    var blob = (state.blob && state.blobKey === stateKey()) ? state.blob : null;
    if (!blob) {
      busy(true);
      var err = null;
      try { blob = await buildBlob(); setShareAnchor(blob); }
      catch (e) { err = e; }
      busy(false);
      if (err) { toast(err && err.message ? err.message : 'PDF를 만들지 못했습니다.', 3600); return; }
    }
    if (startNativeShare(blob, { downloaded: true })) return;
    toast('이 브라우저에서는 공유 창을 열 수 없습니다 — 저장한 PDF를 모바일팩스에서 골라 주세요.', 4200);
  }

  /* 공유: 완성 PDF 를 폰 공유 시트로 + 팩스번호 안내 */
  async function share() {
    if (!state.srcBytes) { toast('동의서 PDF를 먼저 불러오세요.'); return; }

    /* -------- 미니앱: 지금처럼 <a download> 로 공유 시트를 연다 -------- */
    if (state.mode === 'mini') {
      /* 이미 만들어 둔 완성본이 있으면 누른 그 순간에 바로 공유 시트를 연다 */
      if (state.blob && state.blobKey === stateKey()) {
        openShareSheet(state.blob);
        await faxNoteAndMark();
        return;
      }
      busy(true);
      try {
        var mb = await buildBlob();
        setShareAnchor(mb);
        /* PDF를 그제서야 만드느라 누른 손짓이 끊겨 자동 클릭이 막힐 수 있어,
           폴백 버튼을 함께 드러내고 화면을 잠시 그대로 둔다. */
        var opened = openShareSheet(mb, { fallback: true });
        await faxNoteAndMark();
        setTimeout(clearFile, opened ? 1200 : 15000);
      } catch (err) {
        toast(err && err.message ? err.message : 'PDF를 만들지 못했습니다.', 3600);
      } finally { busy(false); }
      return;
    }

    /* -------- 웹(깃허브 페이지 + Apps Script): navigator.share -------- */
    /* 1) 미리 만들어 둔 완성본이 있으면 await 없이 그 자리에서 공유 창을 연다 */
    if (state.blob && state.blobKey === stateKey()) {
      if (startNativeShare(state.blob)) return;
      await saveAndGuide(state.blob);
      return;
    }

    /* 2) 아직 없으면 만들어서 시도 — 이때는 손짓이 끊겨 막힐 수 있으니,
          막히면 안내 패널의 '📤 공유 창 다시 열기'로 한 번 더 누르게 한다 */
    busy(true);
    var blob = null, err2 = null;
    try { blob = await buildBlob(); setShareAnchor(blob); }
    catch (e) { err2 = e; }
    busy(false);
    if (err2) { toast(err2 && err2.message ? err2.message : 'PDF를 만들지 못했습니다.', 3600); return; }
    if (startNativeShare(blob)) return;
    await saveAndGuide(blob);
  }

  async function faxNoteAndMark() {
    var fax = (state.fax || '').trim();
    var copied = fax ? await copyText(fax) : false;
    if (fax) {
      toast(copied
        ? '팩스번호 ' + fax + ' 복사됨 — 모바일팩스에 붙여넣기'
        : '팩스번호 ' + fax + ' — 모바일팩스 번호칸에 직접 입력하세요', 3600);
    }
    markCurrentSent('공유 시트로 넘겼습니다 — 보낸 서류는 목록에서 숨깁니다. (완료됨 보기에서 되돌리기)');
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
      var box = $('#previewPages');
      if (!box || !window.pdfjsLib) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(blob);
        if ($('#previewFrame')) $('#previewFrame').src = previewUrl;
        show($('#previewBox'), true);
        show($('#previewHint'), true);
        return;
      }
      box.innerHTML = '<div style="padding:20px;text-align:center;color:#5d6b7d;font-size:13px">미리보기 화면을 그리는 중…</div>';
      show($('#previewBox'), true);
      show($('#previewHint'), true);
      try {
        if (window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
        }
        var buf = new Uint8Array(await blob.arrayBuffer());
        var pdf;
        try {
          pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
        } catch (ew) {
          pdf = await window.pdfjsLib.getDocument({ data: buf, disableWorker: true }).promise;
        }
        box.innerHTML = '';
        for (var p = 1; p <= pdf.numPages; p++) {
          var page = await pdf.getPage(p);
          var vp0 = page.getViewport({ scale: 1 });
          var targetW = Math.min(680, Math.max(320, (box.clientWidth || 340) - 16)) * (window.devicePixelRatio || 1.5);
          var sc = targetW / vp0.width;
          var vp = page.getViewport({ scale: sc });
          var cv = document.createElement('canvas');
          cv.width = Math.floor(vp.width);
          cv.height = Math.floor(vp.height);
          cv.style.width = '100%';
          cv.style.height = 'auto';
          cv.style.borderRadius = '6px';
          cv.style.background = '#fff';
          cv.style.boxShadow = '0 1px 4px rgba(15,37,64,.12)';
          await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          var tag = document.createElement('div');
          tag.style.cssText = 'font-size:11.5px;color:#5d6b7d;font-weight:700;margin-top:' + (p > 1 ? '4px' : '0');
          tag.textContent = p + ' / ' + pdf.numPages + ' 쪽';
          box.appendChild(tag);
          box.appendChild(cv);
        }
        $('#previewBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('미리보기 — 아래로 내려 3쪽 서명·날짜를 확인하세요.', 2600);
      } catch (err) {
        box.innerHTML = '<div style="padding:16px;text-align:center;color:#c0392b;font-size:13px">미리보기를 불러오지 못했습니다. <b>다운로드</b>로 확인해 주세요.</div>';
      }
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

  /* ---------------- 구글 드라이브 ‘가설동’ 폴더 ----------------
     두 길이 있다.
       · 미니앱: 백엔드 app.py 의 api/files · api/file (드라이브 직결)
       · 그 밖(깃허브 페이지): 저장해 둔 Apps Script 주소로 JSONP
  ------------------------------------------------ */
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

  async function apiJson(path, timeoutMs) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = null;
    if (ctrl) timer = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, timeoutMs || 25000);
    try {
      var res = await fetch(path, {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) {
        var body = null;
        try { body = await res.json(); } catch (e) { body = null; }
        var err = new Error((body && body.error) || ('서버 응답 ' + res.status));
        err.code = (body && body.code) || '';
        throw err;
      }
      return await res.json();
    } finally { if (timer) clearTimeout(timer); }
  }

  /* 조각으로 나눠 오는 PDF (192KB 응답 한도 대응) */
  async function miniFile(id, onProgress) {
    var meta = await apiJson('api/file?id=' + encodeURIComponent(id) + '&meta=1', 45000);
    if (!meta || meta.ok !== true) throw new Error((meta && meta.error) || '파일 정보를 받지 못했습니다.');
    var name = meta.name || '가설동 동의서.pdf';
    if (meta.data) return { bytes: base64ToBytes(meta.data), name: name, id: id };
    var size = Number(meta.size || 0), chunk = Number(meta.chunk || 0), parts = Number(meta.parts || 1);
    if (!size || !chunk || parts < 1) throw new Error('파일 크기를 읽지 못했습니다.');
    var out = new Uint8Array(size);
    for (var k = 0; k < parts; k++) {
      if (onProgress) onProgress(k + 1, parts);
      var d = await apiJson('api/file?id=' + encodeURIComponent(id) + '&part=' + k, 45000);
      if (!d || d.ok !== true || !d.data) throw new Error((d && d.error) || ('조각 ' + (k + 1) + '을 받지 못했습니다.'));
      var b = base64ToBytes(d.data);
      out.set(b, k * chunk);
    }
    return { bytes: out, name: name, id: id };
  }

  function initialDataFiles() {
    try {
      var d = window.initialData;
      if (d && d.ok === true && d.files && d.files.length !== undefined) return d.files;
    } catch (e) { }
    return null;
  }

  function miniShell() {
    state.mode = 'mini';
    show($('#miniFolderBox'), true);
    show($('#appsUrlBox'), false);
    show($('#appsUrlRow'), false);
    $('#appsFolderDesc').classList.add('hidden');
    show($('#noFolderHint'), false);
    $('#filesSub').innerHTML = '아직 보내지 않은 동의서입니다. <b>작성하기</b>를 누르면 서명 화면이 열립니다.';
    var box = $('#miniFolderMeta');
    if (box) box.textContent = 'PDF ' + (state.folderFiles || []).length + '건';
    var bm = $('#brandMark');
    if (bm && !state.srcBytes) bm.textContent = '4사';
  }

  async function refreshMini(force, silent) {
    if (!state.folderFiles.length && !silent) {
      $('#folderList').innerHTML = '<div class="empty">드라이브 ‘가설동’ 폴더를 읽는 중…</div>';
      $('#fileCountBadge').textContent = '불러오는 중';
    }
    try {
      var d = await apiJson('api/files' + (force ? '?refresh=1' : ''), 45000);
      if (!d || d.ok !== true) throw new Error((d && d.error) || '목록을 받지 못했습니다.');
      state.folderFiles = normalizeListFiles(d.files);
      state.insurerTabs = d.insurers || [];
      if (d.folder) state.folderName = d.folder;
      miniShell();
      renderFolderList();
      show($('#miniRetryRow'), false);
    } catch (e) {
      if (silent) return;
      $('#folderList').innerHTML = '<div class="empty">목록을 불러오지 못했습니다 — ' + escapeHtml(e.message || '연결 실패') +
        '<br><span style="color:#93a1b4">PDF 파일 직접 선택으로도 만들 수 있습니다.</span></div>';
      $('#fileCountBadge').textContent = '목록 실패';
      show($('#miniRetryRow'), true);
    }
  }

  function refreshList() {
    if (state.mode === 'mini') { renderFolderList(); return; }
    loadFileList();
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
    if (note) toast(note, 3400);
    refreshList();
  }

  /* ---------------- 가설동 폴더 목록 ---------------- */
  /* 폴더 이름으로 회사 알아보기 — 회사 폴더 이름이 'KB'·'DB'처럼 짧아도 잡는다 */
  function folderInsurer(name) {
    var t = String(name || '').toLowerCase().replace(/\s+/g, '');
    if (!t) return '';
    if (t.indexOf('kb') >= 0) return 'kb';
    if (t.indexOf('메리츠') >= 0 || t.indexOf('meritz') >= 0) return 'meritz';
    if (t.indexOf('삼성') >= 0 || t.indexOf('samsung') >= 0) return 'samsung';
    if (t.indexOf('현대') >= 0 || t.indexOf('hyundai') >= 0) return 'hyundai';
    if (t.indexOf('db') >= 0) return 'db';
    if (t.indexOf('롯데') >= 0 || t.indexOf('lotte') >= 0) return 'lotte';
    if (t.indexOf('한화') >= 0 || t.indexOf('hanwha') >= 0) return 'hanwha';
    if (t.indexOf('흥국') >= 0 || t.indexOf('heungkuk') >= 0) return 'heungkuk';
    return '';
  }

  /* 목록 한 건을 화면이 쓰는 모양으로 맞춘다.
     Apps Script 가 insurer 를 안 줘도 folder 이름에서 회사를 알아내
     회사 배지와 회사 필터가 미니앱과 똑같이 뜨게 한다. */
  function normalizeListFiles(files) {
    var out = [];
    (files || []).forEach(function (f) {
      if (!f || typeof f !== 'object') return;
      var o = {};
      for (var k in f) { if (Object.prototype.hasOwnProperty.call(f, k)) o[k] = f[k]; }
      var ins = String(o.insurer || '').toLowerCase().replace(/[^a-z]/g, '');
      if (!ins && o.folder) ins = Core.detectInsurer(o.folder) || folderInsurer(o.folder);
      o.insurer = ins;
      o.insurerLabel = o.insurerLabel || Core.formLabel(ins) || '';
      out.push(o);
    });
    return out;
  }

  async function loadFileList() {
    if (state.mode === 'mini') { await refreshMini(true, false); return; }
    var url = (state.folderUrl || $('#inAppsUrl').value || '').trim();
    if (!url) {
      show($('#noFolderHint'), true);
      show($('#folderList'), false);
      $('#fileCountBadge').textContent = '📁 연결 필요';
      $('#filesSub').innerHTML = '아래에서 PDF를 골라 바로 작성할 수 있습니다. 상단 <b>📁</b> 로 ‘가설동’ 폴더를 연결하면 서류 목록이 자동으로 뜹니다.';
      return;
    }
    $('#filesSub').innerHTML = '아직 보내지 않은 동의서입니다. <b>작성하기</b>를 누르면 서명 화면이 열립니다.';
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
      state.folderFiles = normalizeListFiles(data.files);
      state.insurerTabs = data.insurers || [];
      state.folderName = data.folder || state.folderName || '';
      state.listNote = data.note || '';
      renderFolderList();
    } catch (e) {
      box.innerHTML = '<div class="empty">목록을 불러오지 못했습니다 — ' + escapeHtml(e.message || '연결 실패') +
        '<br><span style="color:#93a1b4">PDF 파일 직접 선택으로도 만들 수 있습니다.</span>' +
        (state.folderUrl ? '<br><span style="color:#93a1b4">📁 에 넣은 웹앱 주소가 .../exec 로 끝나는지 다시 확인해 주세요.</span>' : '') +
        '</div>';
      $('#fileCountBadge').textContent = '목록 실패';
      show($('#noFolderHint'), !state.folderUrl);
    }
  }

  /* 회사 배지 — [KB손보] [메리츠] [삼성화재] */
  function insBadge(f) {
    var lab = f.insurerLabel || Core.formLabel(f.insurer) || '';
    if (!lab) return '';
    var key = String(f.insurer || 'x').toLowerCase().replace(/[^a-z]/g, '') || 'x';
    return '<span class="insbadge ' + key + '">' + escapeHtml(lab) + '</span>';
  }

  /* 회사별 필터 탭 — 전체 / KB / 메리츠 / 삼성 … */
  function renderFilterTabs(all) {
    var row = $('#filterRow');
    if (!row) return;
    var counts = {}, order = [], labels = {};
    all.forEach(function (f) {
      var k = f.insurer || '';
      var lab = f.insurerLabel || Core.formLabel(k) || '기타';
      if (!counts[k]) { counts[k] = 0; order.push(k); labels[k] = lab; }
      counts[k]++;
    });
    if (order.length < 2) { row.innerHTML = ''; show(row, false); return; }
    var seq = Core.FORM_ORDER.filter(function (k) { return counts[k]; });
    order.forEach(function (k) { if (seq.indexOf(k) < 0) seq.push(k); });
    var html = '<button type="button" class="chip' + (state.filter === '' ? ' on' : '') + '" data-ins="">전체 ' + all.length + '</button>';
    seq.forEach(function (k) {
      html += '<button type="button" class="chip' + (state.filter === k ? ' on' : '') + '" data-ins="' + escapeHtml(k) + '">' +
        escapeHtml(labels[k] || '기타') + ' ' + counts[k] + '</button>';
    });
    row.innerHTML = html;
    show(row, true);
    $$('.chip', row).forEach(function (b) {
      b.addEventListener('click', function () {
        state.filter = b.getAttribute('data-ins') || '';
        renderFolderList();
      });
    });
  }

  function renderFolderList() {
    var box = $('#folderList');
    var all = state.folderFiles || [];
    var sentCount = all.filter(isSent).length;
    var badge = $('#fileCountBadge');
    if (badge) badge.textContent = (all.length - sentCount) + '건 대기';
    if (state.mode === 'mini') miniShell();
    renderFilterTabs(all);
    if (!all.length) {
      box.innerHTML = '<div class="empty">' +
        escapeHtml(state.listNote || '폴더에 PDF가 없습니다.') +
        (state.listNote ? '' : '<br><span style="color:#93a1b4">구글 드라이브 ‘가설동’ 폴더에 동의서 PDF를 넣어 주세요.</span>') +
        '</div>';
      return;
    }
    var pool = state.filter ? all.filter(function (f) { return (f.insurer || '') === state.filter; }) : all;
    var rows = state.showSent ? pool : pool.filter(function (f) { return !isSent(f); });
    box.innerHTML = '';
    if (!rows.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.innerHTML = '아직 보낼 동의서가 없습니다.<br><span style="color:#93a1b4">발송 완료 ' + sentCount + '건은 아래 <b>완료됨 보기</b>에서 다시 꺼낼 수 있습니다.</span>';
      box.appendChild(e);
    }
    rows.forEach(function (f) {
      var sent = isSent(f);
      var mini = state.mode === 'mini';
      var row = document.createElement('div');
      row.className = 'fileitem' + (sent ? ' sent' : '');
      row.innerHTML =
        '<span class="nmbt">' +
        '<span class="nm">' + insBadge(f) + escapeHtml(f.name || '') + (sent ? '<span class="sentbadge">발송 완료</span>' : '') +
        (f.driveDeleted ? '<span class="sentbadge kept">사본 보관중</span>' : '') +
        (f.synced === false ? '<span class="sentbadge" style="background:#fff3e5;color:#b4520d">받는 중</span>' : '') + '</span>' +
        '<span class="dt">' + (!f.insurer && f.folder ? escapeHtml(f.folder) + ' 폴더 · ' : '') + escapeHtml(f.updatedText || '') + (f.size ? ' · ' + Math.round(f.size / 1024) + 'KB' : '') + '</span>' +
        '</span>' +
        '<button type="button" class="go">작성하기</button>' +
        '<button type="button" class="markbtn">' + (sent ? '되돌리기' : '발송 완료') + '</button>' +
        (mini ? '<button type="button" class="del" aria-label="목록에서 지우기" title="목록에서 지우기">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
          '<path d="M4 7h16M9.5 7V4.8h5V7M6.6 7l.8 12.3a1.7 1.7 0 0 0 1.7 1.6h5.8a1.7 1.7 0 0 0 1.7-1.6L17.4 7" ' +
          'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : '');
      row.querySelector('.go').addEventListener('click', function () { openFolderFile(f); });
      row.querySelector('.markbtn').addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (sent) { unmarkSent(f); toast('발송 완료를 되돌렸습니다.'); }
        else { markSent(f); toast('발송 완료로 표시했습니다.'); }
        renderFolderList();
      });
      var delBtn = row.querySelector('.del');
      if (delBtn) delBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        askConfirm('목록에서 지울까요?',
          (f.name || '이 서류') + '\n이 미니앱 목록에서만 감춥니다. 드라이브 원본과 내려받은 사본은 그대로 둡니다.',
          '지우기', function () { deleteFromList(f); });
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

  /* 목록에서만 정리 — 백엔드가 정리한 fileId 를 기억해 다음 목록에서도 뺀다 */
  async function deleteFromList(f) {
    var id = (f && f.id) || '';
    if (!id) { toast('파일 번호를 찾지 못했습니다.'); return; }
    try {
      var res = await fetch('api/delete', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ id: id })
      });
      var d = null;
      try { d = await res.json(); } catch (e) { d = null; }
      if (!res.ok || !d || d.ok !== true) throw new Error((d && d.error) || ('서버 응답 ' + res.status));
      state.folderFiles = (state.folderFiles || []).filter(function (x) { return x.id !== id; });
      renderFolderList();
      toast('목록에서 지웠습니다. 사본은 그대로 보관합니다.', 2800);
    } catch (e) {
      toast('지우지 못했습니다 — ' + (e && e.message ? e.message : '연결 실패'), 3600);
    }
  }

  async function openFolderFile(f) {
    if (state.mode === 'mini') {
      toast('PDF를 가져오는 중…', 2200);
      try {
        var got = await miniFile(f.id, function (k, n) {
          if (n > 1) toast('PDF를 가져오는 중… ' + k + '/' + n, 900);
        });
        show($('#syncAsk'), false);
        await loadPdfBytes(got.bytes, got.name || f.name || '가설동 동의서.pdf', {
          fileId: f.id, insurer: f.insurer, insurerGuess: f.insurerGuess
        });
        toast('서류를 열었습니다 — 서명하고 보내세요.', 2200);
      } catch (e) {
        toast(e.message || '파일을 불러오지 못했습니다.', 4200);
        if (e.code === 'not_synced') show($('#syncAsk'), true);
      }
      return;
    }
    var url = (state.folderUrl || $('#inAppsUrl').value || '').trim();
    if (!url) { toast('📁 구글 드라이브 연결이 필요합니다.', 3000); return; }
    toast('PDF를 가져오는 중…', 1800);
    try {
      var data = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=file&id=' + encodeURIComponent(f.id), 30000);
      if (!data || data.ok !== true || !data.data) throw new Error((data && data.error) || '파일을 받지 못했습니다.');
      var bytes = base64ToBytes(data.data);
      closeSheet($('#sheetFolder'));
      await loadPdfBytes(bytes, data.name || f.name || '가설동 동의서.pdf', {
        fileId: f.id, insurer: f.insurer, insurerGuess: f.insurerGuess
      });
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
     · ?apps=URL : 폴더 URL 지정/변경 */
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

  function latestUnsent() {
    var pick = (state.folderFiles || []).filter(function (f) { return !isSent(f); });
    return pick.length ? pick[0] : ((state.folderFiles || [])[0] || null);
  }

  async function boot() {
    var p = params();
    var apps = (p.get('apps') || p.get('folderUrl') || p.get('folder') || '').trim();
    if (apps) {
      state.mode = 'apps';
      state.folderUrl = apps;
      $('#inAppsUrl').value = apps;
      try { localStorage.setItem(LS_FOLDER, apps); } catch (e) { }
    }
    var fileId = (p.get('fileId') || p.get('file') || p.get('id') || '').trim();
    var auto = (p.get('auto') || '').trim();

    /* 1) 드라이브 연결 방식 확인 — 미니앱이면 백엔드가 곧바로 답한다 */
    if (!apps) {
      var init = initialDataFiles();
      if (init) { state.mode = 'mini'; state.folderFiles = init; miniShell(); }
    }
    if (!state.mode && !apps) {
      try {
        var ping = await apiJson('api/files', 12000);
        if (ping) {   // 우리 백엔드가 답했다 = 미니앱 안
          state.mode = 'mini';
          state.folderFiles = ping.files || [];
          miniShell();
        }
      } catch (e) { /* 백엔드 없음 — 파일 선택/Apps Script 모드 */ }
    }

    /* 2) 바로 열 파일이 없으면 목록 화면에서 멈춘다 */
    if (auto !== '1' && !fileId) {
      if (state.mode === 'mini') {
        renderFolderList();
        refreshMini(false, true);   // 캐시가 신선하면 드라이브를 다시 부르지 않는다
      } else {
        loadFileList();
      }
      return;
    }

    /* 3) fileId / auto=1 → 작성 화면 */
    state.loading = true;
    note(fileId ? '지정한 서류를 여는 중…' : '미발송 최신 서류를 여는 중…', true);
    try {
      var got = null;
      if (state.mode === 'mini') {
        if (!fileId) {
          if (!state.folderFiles.length) await refreshMini(true, true);
          var pick = latestUnsent();
          if (!pick) throw new Error('가설동 폴더에 PDF가 없습니다.');
          fileId = pick.id;
        }
        got = await miniFile(fileId, function (k, n) { if (n > 1) note('서류를 가져오는 중… ' + k + '/' + n, true); });
      } else {
        var url = (state.folderUrl || '').trim();
        if (!url) {
          note('📁 구글 드라이브 연결이 없습니다. 상단 📁 에서 한 번 연결해 주세요.', false);
          show($('#noFolderHint'), true);
          return;
        }
        got = fileId ? await requestFileById(url, fileId) : await requestLatest(url);
        if (!fileId && isSent(got)) {
          try {
            var list = await jsonp(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=list', 20000);
            var pick2 = (list && list.files ? list.files : []).filter(function (f) { return !isSent(f); })[0];
            if (pick2) got = await requestFileById(url, pick2.id);
          } catch (e) { }
        }
      }
      await loadPdfBytes(got.bytes, got.name, { silent: true, fileId: got.id });
      show($('#autoNote'), false);
    } catch (e) {
      note('자동으로 열지 못했습니다 — ' + escapeHtml(e.message || '연결 실패') + '<br><span style="color:#5d6b7d">아래 목록에서 골라 주세요.</span>', false);
      if (state.mode === 'mini') { renderFolderList(); refreshMini(true, true); }
      else if (state.folderUrl) loadFileList();
    } finally {
      state.loading = false;
    }
  }

  function closeSheet(el) { el.classList.remove('show'); }

  /* ---------------- 초기화 ---------------- */
  function init() {
    syncDateInputs();
    bindFax();
    $('#inFax').value = state.fax;

    pads.signer = createPad($('#padSigner'), $('#hintSigner'), 'signer');
    pads.g1 = createPad($('#padG1'), $('#hintG1'), 'guardian1');

    $('#btnPickFile').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      try { await loadPdfBytes(await readFileBytes(f), f.name); }
      catch (err) { toast('파일을 여는 데 실패했습니다.'); }
    });
    $('#btnClearFile').addEventListener('click', clearFile);
    if ($('#btnTopBack')) $('#btnTopBack').addEventListener('click', clearFile);
    if ($('#btnBottomBack')) $('#btnBottomBack').addEventListener('click', clearFile);
    if ($('.brand')) $('.brand').addEventListener('click', function () {
      if (state.srcBytes) clearFile();
    });
    window.addEventListener('popstate', function () {
      if (state.srcBytes) clearFile();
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
        askText('서명할 이름', '서명 칸에 넣을 이름을 적어 주세요. 이름이 그대로 서명이 됩니다.', '예: 김진수', '', function (v) {
          if (!v) return;
          state.name = v;
          $('#factName').textContent = v;
          applyNameSig();
        });
        return;
      }
      applyNameSig();
    });
    function applyNameSig() {
      pads.signer.clear();
      state.usingName.signer = true;
      state.blobKey = '';
      pads.signer.previewName(state.name);
      toast('이름으로 서명합니다: ' + state.name, 2200);
    }
    $('#btnClearSigner').addEventListener('click', function () { pads.signer.clear(); });

    /* 친권자 이름 입력 + 이름으로 대신 */
    function bindGuardian(k, padKey, inputSel, hintSel) {
      var input = $(inputSel);
      if (input) {
        input.addEventListener('input', function () {
          var v = (input.value || '').trim();
          state.gname[k] = v;
          state.blobKey = '';
          updateWhoLabels();
          var hint = $(hintSel);
          if (state.usingName[k] && v) pads[padKey].previewName(v);
          if (!state.sig[k] && hint) {
            hint.style.display = '';
            hint.textContent = v
              ? v + ' 이름으로 서명됩니다 · 직접 쓰려면 여기에'
              : '법정대리인 서명';
          }
          schedulePrebuild();
        });
      }
      return function useName() {
        var v = input ? (input.value || '').trim() : '';
        if (!v && state.name) { v = state.name; if (input) input.value = v; }
        if (!v) {
          askText('법정대리인(친권자) 이름', '서명 칸에 넣을 법정대리인 이름을 적어 주세요.', '예: 김영희', '', function (ask) {
            if (!ask) return;
            if (input) input.value = ask;
            state.gname[k] = ask;
            applyGuardianName(ask);
          });
          return;
        }
        applyGuardianName(v);
      };
      function applyGuardianName(v) {
        state.gname[k] = v;
        state.usingName[k] = true;
        state.blobKey = '';
        state.sig[k] = null;
        pads[padKey].previewName(v);
        toast('이름으로 서명합니다: ' + v, 2200);
      }
    }
    var useG1 = bindGuardian('guardian1', 'g1', '#inG1Name', '#hintG1');
    $('#btnTypeG1').addEventListener('click', useG1);
    $('#btnClearG1').addEventListener('click', function () { pads.g1.clear(); state.usingName.guardian1 = false; });

    $('#chkGuardian').addEventListener('change', function (e) {
      state.guardian = e.target.checked;
      show($('#guardianPanel'), state.guardian);
      state.blobKey = '';
      updateWhoLabels();
      if (state.guardian) {
        setTimeout(function () { pads.g1.resize(); }, 40);
        $('#guardianPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      schedulePrebuild();
    });

    $('#btnShare').addEventListener('click', share);
    /* 보내기 결과 안내 패널 — 공유가 막혔을 때만 쓰는 버튼들 */
    if ($('#btnReShare')) $('#btnReShare').addEventListener('click', reShareFromPanel);
    if ($('#btnMarkSent')) $('#btnMarkSent').addEventListener('click', function () {
      markCurrentSent('발송 완료로 표시했습니다 — 목록에서 숨겼습니다.');
      hideSendPanel();
      setTimeout(clearFile, 700);
    });
    if ($('#btnSendPanelBack')) $('#btnSendPanelBack').addEventListener('click', function () {
      hideSendPanel();
      clearFile();
    });
    if ($('#btnSendPanelFax')) $('#btnSendPanelFax').addEventListener('click', async function () {
      var ok = await copyText((state.fax || '').trim() || DEFAULT_FAX);
      toast(ok ? '팩스번호를 복사했습니다.' : '번호를 길게 눌러 복사해 주세요.', 3000);
    });
    $('#btnMake').addEventListener('click', function () {
      makeAndThen(function (blob) { downloadBlob(blob); toast('완성본을 저장했습니다.', 2600); });
    });
    $('#btnDownload').addEventListener('click', function () {
      makeAndThen(function (blob) { downloadBlob(blob); toast('완성본을 저장했습니다.', 2600); });
    });
    $('#btnPreview').addEventListener('click', preview);
    $('#btnFaxCopy').addEventListener('click', async function () {
      var ok = await copyText((state.fax || '').trim());
      toast(ok ? '팩스번호를 복사했습니다.' : '번호를 길게 눌러 복사하거나 아래 칸에 직접 입력하세요.', 3200);
    });

    /* 이름 입력 시트 */
    $('#askOk').addEventListener('click', function () {
      var v = ($('#askInput').value || '').trim();
      var cb = askCb;
      closeAsk();
      if (cb) cb(v);
    });
    $('#askCancel').addEventListener('click', closeAsk);
    $('#confirmOk').addEventListener('click', function () {
      var cb = confirmCb;
      closeConfirm();
      if (cb) cb();
    });
    $('#confirmCancel').addEventListener('click', closeConfirm);
    $('#sheetConfirm').addEventListener('click', function (e) {
      if (e.target === this) closeConfirm();
    });
    $('#askInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#askOk').click(); }
    });

    /* 폴더 설정 / 새로고침 */
    state.folderUrl = localStorage.getItem(LS_FOLDER) || '';
    $('#inAppsUrl').value = state.folderUrl;
    $('#btnFolder').addEventListener('click', function () { $('#sheetFolder').classList.add('show'); });
    $('#btnFolderSave').addEventListener('click', function () {
      state.folderUrl = ($('#inAppsUrl').value || '').trim();
      state.mode = state.folderUrl ? 'apps' : state.mode;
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
    $('#btnMiniRefresh').addEventListener('click', function () {
      closeSheet($('#sheetFolder'));
      toast('드라이브 목록을 새로 불러옵니다…');
      refreshMini(true, false);
    });
    $('#btnMiniRetry').addEventListener('click', function () { refreshMini(true, false); });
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

    /* 탭에 두었다 다시 볼 때 목록이 최신인지 확인 */
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.mode === 'mini' &&
        !$('#cardFiles').classList.contains('hidden')) {
        refreshMini(false, true);
      }
    });

    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
