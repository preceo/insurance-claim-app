/* ============================================================
   클레임메이트 · 문서 가장자리 조정 (v1.6.0)
   - 4점 원근 보정: 순수 Canvas 역 호모그래피 워프(외부 라이브러리 없음)
   - 90° 좌/우 회전, 보정 모드(원본 컬러 · 선명한 문서 · 흑백 스캔)
   - Pointer Events + touch-action:none → 마우스·터치 동시 지원
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const MAX_SRC = 2400;   // 워프에 쓰는 원본의 최대 긴 변(px)
  const MAX_OUT = 1800;   // 결과 JPEG의 최대 긴 변(px)
  const MIN_OUT = 480;    // 너무 작은 영역을 골라도 이만큼은 확보
  const MODES = ['original', 'sharp', 'bw'];
  const MODE_LABEL = { original: '원본 컬러', sharp: '선명한 문서', bw: '흑백 스캔' };

  const S = {
    active: false,
    queue: [], qi: 0, att: null,
    img: null, url: '', iw: 0, ih: 0,
    rot: 0, mode: 'original',
    pts: [], drag: null,
    W: 0, H: 0, dpr: 1,
    base: null, busy: false, hooks: null
  };
  const el = {};
  let ready = false;

  /* ---------------- 유틸 ---------------- */
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), 2800);
  }
  const fullPts = () => [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }
  ];
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function isFull(pts, eps) {
    const t = eps == null ? 0.004 : eps;
    const d = fullPts();
    return pts.every((p, i) => Math.abs(p.x - d[i].x) < t && Math.abs(p.y - d[i].y) < t);
  }

  function quadArea(p) {
    let a = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      a += p[i].x * p[j].y - p[j].x * p[i].y;
    }
    return Math.abs(a) / 2;
  }

  function isConvex(p) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
      const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cr) < 1e-9) continue;
      const s = cr > 0 ? 1 : -1;
      if (!sign) sign = s;
      else if (s !== sign) return false;
    }
    return sign !== 0;
  }

  /* ---------------- DOM ---------------- */
  function initDom() {
    if (ready) return;
    el.modal = $('#cropModal');
    if (!el.modal) return;
    el.stage = $('#cropStage');
    el.frame = $('#cropFrame');
    el.canvas = $('#cropCanvas');
    el.handles = $('#cropHandles');
    el.step = $('#cropStep');
    el.busy = $('#cropBusy');
    el.btnApply = $('#cropApply');
    el.btnSkip = $('#cropSkip');
    el.btnClose = $('#cropClose');
    el.btnRotL = $('#cropRotL');
    el.btnRotR = $('#cropRotR');
    el.btnReset = $('#cropReset');
    el.modes = $('#cropModes');
    el.ctx = el.canvas.getContext('2d');

    [
      'corner', 'corner', 'corner', 'corner',
      'edge h', 'edge v', 'edge h', 'edge v'
    ].forEach((cls, i) => {
      const d = document.createElement('div');
      d.className = 'crop-h ' + cls;
      d.dataset.k = i < 4 ? String(i) : 'm' + (i - 4);
      el.handles.appendChild(d);
    });

    el.handles.addEventListener('pointerdown', onDown);
    el.btnApply.addEventListener('click', applyNow);
    el.btnSkip.addEventListener('click', () => next(false));
    el.btnClose.addEventListener('click', () => close(false));
    el.btnRotL.addEventListener('click', () => rotate(-1));
    el.btnRotR.addEventListener('click', () => rotate(1));
    el.btnReset.addEventListener('click', resetFrame);
    el.modes.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (b && !S.busy) setMode(b.dataset.mode);
    });
    window.addEventListener('resize', () => { if (S.active) layout(); });
    document.addEventListener('keydown', (e) => {
      if (!S.active) return;
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'Enter') { e.preventDefault(); applyNow(); }
    });
    ready = true;
  }

  /* ---------------- 열기 / 닫기 ---------------- */
  function edit(queue, startIndex, hooks) {
    initDom();
    if (!el.modal || S.active) return;
    const list = (queue || []).filter((a) => a && a.kind === 'image');
    if (!list.length) return;
    S.queue = list.slice();
    S.qi = clamp(startIndex || 0, 0, list.length - 1);
    S.hooks = hooks || {};
    S.active = true;
    document.body.classList.add('crop-open');
    el.modal.classList.remove('hidden');
    loadCurrent();
  }

  function loadCurrent() {
    const att = S.queue[S.qi];
    if (!att) { close(true); return; }
    S.att = att;
    S.rot = 0;
    S.pts = fullPts();
    updateHud();
    setMode(S.mode, true);
    const src = att.origFile || att.file;
    loadImage(src).then(() => {
      if (!S.active || S.att !== att) return;
      S.iw = S.img.naturalWidth || S.img.width;
      S.ih = S.img.naturalHeight || S.img.height;
      if (!S.iw || !S.ih) throw new Error('empty');
      S.pts = fullPts();
      layout();
      el.modal.classList.remove('crop-loading');
    }).catch(() => {
      toast('이 사진은 미리보기를 만들 수 없어 그대로 첨부합니다.');
      next(false);
    });
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      if (S.url) { URL.revokeObjectURL(S.url); S.url = ''; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = 'sync';
      img.onload = () => {
        if (!img.naturalWidth) { URL.revokeObjectURL(url); reject(new Error('empty')); return; }
        S.url = url;
        S.img = img;
        resolve(img);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function close(applied) {
    if (!S.active) return;
    S.active = false;
    S.drag = null;
    S.busy = false;
    el.busy.classList.add('hidden');
    el.btnApply.disabled = false;
    el.modal.classList.add('hidden');
    el.modal.classList.remove('crop-loading');
    document.body.classList.remove('crop-open');
    if (S.url) { URL.revokeObjectURL(S.url); S.url = ''; }
    S.img = null;
    S.att = null;
    const hooks = S.hooks;
    S.hooks = null;
    S.queue = [];
    S.qi = 0;
    if (hooks && hooks.onFinish) hooks.onFinish(applied);
  }

  function next(applied) {
    S.qi++;
    if (S.qi < S.queue.length) loadCurrent();
    else close(applied);
  }

  /* ---------------- 화면 ---------------- */
  function updateHud() {
    const n = S.queue.length;
    el.step.textContent = (S.qi + 1) + ' / ' + n;
    el.btnApply.textContent = (S.qi + 1 < n) ? '✔ 적용 · 다음' : '✔ 적용';
    el.btnSkip.textContent = (S.qi + 1 < n) ? '이대로 건너뛰기' : '편집 안 함';
  }

  function layout() {
    if (!S.img) return;
    const swap = S.rot % 180 !== 0;
    const rw = swap ? S.ih : S.iw;
    const rh = swap ? S.iw : S.ih;
    const box = fitBox(rw, rh);
    S.dpr = Math.min(2, window.devicePixelRatio || 1);
    el.frame.style.width = box.w + 'px';
    el.frame.style.height = box.h + 'px';
    el.canvas.style.width = box.w + 'px';
    el.canvas.style.height = box.h + 'px';
    S.W = Math.max(1, Math.round(box.w * S.dpr));
    S.H = Math.max(1, Math.round(box.h * S.dpr));
    el.canvas.width = S.W;
    el.canvas.height = S.H;
    buildBase();
    buildShown();
    paint();
    placeHandles();
  }

  function fitBox(rw, rh) {
    const r = el.stage.getBoundingClientRect();
    const availW = Math.max(80, r.width - 26);
    const availH = Math.max(80, r.height - 44);
    const s = Math.min(availW / rw, availH / rh);
    return { w: Math.max(1, Math.round(rw * s)), h: Math.max(1, Math.round(rh * s)) };
  }

  // 회전만 반영한 원본 표시 캔버스
  function buildBase() {
    const cv = S.orig || document.createElement('canvas');
    cv.width = S.W;
    cv.height = S.H;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    drawRotated(c, S.W, S.H, S.rot);
    S.orig = cv;
  }

  // 보정 모드까지 반영한 표시 캔버스 — 사각형 안쪽만 보정한다(결과와 같은 느낌)
  function buildShown() {
    if (!S.orig) return;
    const cv = S.base || document.createElement('canvas');
    cv.width = S.W;
    cv.height = S.H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(S.orig, 0, 0);
    if (S.mode !== 'original') {
      try {
        const id = c.getImageData(0, 0, S.W, S.H);
        enhancePixels(id.data, S.W, S.H, S.mode, quadMask(S.W, S.H, S.pts));
        c.putImageData(id, 0, 0);
      } catch (e) { /* 캔버스 읽기 실패 시 원본 유지 */ }
    }
    S.base = cv;
  }

  // 선택 영역 마스크(0/1) — 미리보기 보정을 그 안쪽에만 적용
  function quadMask(W, H, pts) {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.beginPath();
    c.moveTo(pts[0].x * W, pts[0].y * H);
    for (let i = 1; i < 4; i++) c.lineTo(pts[i].x * W, pts[i].y * H);
    c.closePath();
    c.fillStyle = '#fff';
    c.fill();
    const data = c.getImageData(0, 0, W, H).data;
    const mask = new Uint8Array(W * H);
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) mask[i] = data[p] > 127 ? 1 : 0;
    return mask;
  }

  function drawRotated(ctx, W, H, rot) {
    const iw = S.iw, ih = S.ih;
    const tw = rot % 180 === 0 ? iw : ih;
    const th = rot % 180 === 0 ? ih : iw;
    ctx.save();
    ctx.scale(W / tw, H / th);
    if (rot === 90) { ctx.translate(ih, 0); ctx.rotate(Math.PI / 2); }
    else if (rot === 180) { ctx.translate(iw, ih); ctx.rotate(Math.PI); }
    else if (rot === 270) { ctx.translate(0, iw); ctx.rotate(-Math.PI / 2); }
    ctx.drawImage(S.img, 0, 0);
    ctx.restore();
  }

  function paint() {
    const g = el.ctx;
    g.clearRect(0, 0, S.W, S.H);
    if (S.base) g.drawImage(S.base, 0, 0);

    const q = S.pts;
    const P = q.map((p) => ({ x: p.x * S.W, y: p.y * S.H }));
    g.save();
    // 바깥 어둡게
    g.beginPath();
    g.rect(0, 0, S.W, S.H);
    g.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < 4; i++) g.lineTo(P[i].x, P[i].y);
    g.closePath();
    g.fillStyle = 'rgba(4, 12, 14, .58)';
    g.fill('evenodd');
    // 초록 테두리
    g.beginPath();
    g.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < 4; i++) g.lineTo(P[i].x, P[i].y);
    g.closePath();
    g.strokeStyle = '#3fe08c';
    g.lineWidth = Math.max(2, 2 * S.dpr);
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  }

  function placeHandles() {
    const q = S.pts;
    const pos = [
      q[0], q[1], q[2], q[3],
      mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0])
    ];
    const nodes = el.handles.children;
    for (let i = 0; i < nodes.length && i < pos.length; i++) {
      nodes[i].style.left = (pos[i].x * 100).toFixed(3) + '%';
      nodes[i].style.top = (pos[i].y * 100).toFixed(3) + '%';
    }
  }

  /* ---------------- 드래그 ---------------- */
  function onDown(ev) {
    const h = ev.target.closest ? ev.target.closest('.crop-h') : null;
    if (!h || S.busy) return;
    ev.preventDefault();
    const rect = el.frame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    S.drag = {
      k: h.dataset.k,
      rect,
      start: {
        x: (ev.clientX - rect.left) / rect.width,
        y: (ev.clientY - rect.top) / rect.height
      },
      orig: S.pts.map((p) => ({ x: p.x, y: p.y }))
    };
    try { h.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    h.addEventListener('pointermove', onMove);
    h.addEventListener('pointerup', onUp);
    h.addEventListener('pointercancel', onUp);
  }

  function onMove(ev) {
    const d = S.drag;
    if (!d) return;
    ev.preventDefault();
    const r = d.rect;
    const x = (ev.clientX - r.left) / r.width;
    const y = (ev.clientY - r.top) / r.height;
    let dx = x - d.start.x;
    let dy = y - d.start.y;
    const pts = d.orig.map((p) => ({ x: p.x, y: p.y }));

    if (d.k.length === 1) {
      const i = +d.k;
      pts[i].x = clamp(d.orig[i].x + dx, 0, 1);
      pts[i].y = clamp(d.orig[i].y + dy, 0, 1);
    } else {
      const i = +d.k.slice(1);
      const j = (i + 1) % 4;
      const a = d.orig[i], b = d.orig[j];
      const loX = Math.min(a.x, b.x), hiX = Math.max(a.x, b.x);
      const loY = Math.min(a.y, b.y), hiY = Math.max(a.y, b.y);
      dx = clamp(dx, -loX, 1 - hiX);
      dy = clamp(dy, -loY, 1 - hiY);
      pts[i].x += dx; pts[i].y += dy;
      pts[j].x += dx; pts[j].y += dy;
    }
    S.pts = pts;
    paint();
    placeHandles();
  }

  function onUp(ev) {
    const d = S.drag;
    if (!d) return;
    S.drag = null;
    const h = ev.currentTarget;
    if (h) {
      h.removeEventListener('pointermove', onMove);
      h.removeEventListener('pointerup', onUp);
      h.removeEventListener('pointercancel', onUp);
      try { h.releasePointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    }
    // 영역이 바뀌었으니 미리보기 보정을 다시 계산
    if (S.mode !== 'original') { buildShown(); paint(); }
  }

  /* ---------------- 회전 · 초기화 · 모드 ---------------- */
  function rotatedPts(pts, dir) {
    const out = new Array(4);
    pts.forEach((p, i) => {
      const np = dir > 0 ? { x: 1 - p.y, y: p.x } : { x: p.y, y: 1 - p.x };
      out[dir > 0 ? (i + 1) % 4 : (i + 3) % 4] = np;
    });
    return out;
  }

  function rotate(dir) {
    if (!S.active || S.busy) return;
    S.rot = (S.rot + (dir > 0 ? 90 : 270)) % 360;
    S.pts = rotatedPts(S.pts, dir);
    layout();
  }

  function resetFrame() {
    if (!S.active || S.busy) return;
    S.pts = fullPts();
    if (S.mode !== 'original') buildShown();
    paint();
    placeHandles();
    toast('전체 영역으로 되돌렸습니다.');
  }

  function setMode(mode, silent) {
    S.mode = MODES.indexOf(mode) >= 0 ? mode : 'original';
    if (el.modes) {
      Array.from(el.modes.children).forEach((b) => {
        b.classList.toggle('on', b.dataset.mode === S.mode);
      });
    }
    if (silent || !S.orig) return;
    buildShown();
    paint();
  }

  /* ---------------- 적용 ---------------- */
  function applyNow() {
    if (!S.active || S.busy) return;
    const att = S.att;
    if (!att) return;
    const pts = S.pts.map((p) => ({ x: p.x, y: p.y }));
    const rot = S.rot, mode = S.mode;
    const changed = rot !== 0 || mode !== 'original' || !isFull(pts);
    if (!changed) { next(false); return; }
    if (!isConvex(pts) || quadArea(pts) < 0.008) {
      toast('네 모서리가 엇갈렸습니다. 사각형 모양이 되게 맞춰 주세요.');
      return;
    }

    S.busy = true;
    el.busy.classList.remove('hidden');
    el.btnApply.disabled = true;

    setTimeout(() => {
      try {
        const src = makeSource(rot);
        const out = warp(src, pts);
        if (mode !== 'original') {
          const c = out.getContext('2d', { willReadFrequently: true });
          const id = c.getImageData(0, 0, out.width, out.height);
          enhancePixels(id.data, out.width, out.height, mode);
          c.putImageData(id, 0, 0);
        }
        out.toBlob((blob) => {
          if (!blob) { finishApply(null, '사진을 저장하지 못했습니다.'); return; }
          const plain = String(att.origName || att.name || '첨부').replace(/\.[^.]+$/, '');
          const name = plain + '_보정.jpg';
          const file = new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
          if (!att.origFile) att.origFile = att.file;
          att.file = file;
          att.name = name;
          att.size = file.size;
          att.edited = true;
          att.crop = { mode: mode, rot: rot };
          if (att.thumbUrl) { URL.revokeObjectURL(att.thumbUrl); att.thumbUrl = ''; }
          finishApply(att, null);
        }, 'image/jpeg', 0.92);
      } catch (err) {
        console.error('[crop]', err);
        finishApply(null, '보정 중 문제가 생겼습니다. 사진을 그대로 첨부합니다.');
      }
    }, 40);
  }

  function finishApply(att, warn) {
    S.busy = false;
    el.busy.classList.add('hidden');
    el.btnApply.disabled = false;
    if (warn) toast(warn);
    else if (att) toast('가장자리를 보정했습니다.');
    if (att && S.hooks && S.hooks.onUpdate) S.hooks.onUpdate(att);
    next(!!att);
  }

  /* ---------------- 원본 캔버스 · 워프 ---------------- */
  function makeSource(rot) {
    const swap = rot % 180 !== 0;
    const rw = swap ? S.ih : S.iw;
    const rh = swap ? S.iw : S.ih;
    const s = Math.min(1, MAX_SRC / Math.max(rw, rh));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(rw * s));
    cv.height = Math.max(1, Math.round(rh * s));
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    drawRotated(c, cv.width, cv.height, rot);
    return cv;
  }

  function warp(srcCv, pts) {
    const sw = srcCv.width, sh = srcCv.height;
    const P = pts.map((p) => ({ x: p.x * sw, y: p.y * sh }));
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const wA = (dist(P[0], P[1]) + dist(P[3], P[2])) / 2;
    const hA = (dist(P[0], P[3]) + dist(P[1], P[2])) / 2;
    const ratio = wA / Math.max(1, hA);
    const long = clamp(Math.max(wA, hA), MIN_OUT, MAX_OUT);
    let W, H;
    if (ratio >= 1) { W = Math.round(long); H = Math.round(long / ratio); }
    else { H = Math.round(long); W = Math.round(long * ratio); }
    W = clamp(W, 80, 2600);
    H = clamp(H, 80, 2600);

    // 사각형(0,0)(1,0)(1,1)(0,1) → 촬영된 사각형으로 보내는 호모그래피
    const x0 = P[0].x, y0 = P[0].y, x1 = P[1].x, y1 = P[1].y;
    const x2 = P[2].x, y2 = P[2].y, x3 = P[3].x, y3 = P[3].y;
    const sx = x0 - x1 + x2 - x3;
    const sy = y0 - y1 + y2 - y3;
    let a, b, c, d, e, f, g, h;
    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
      a = x1 - x0; b = x2 - x1; c = x0;
      d = y1 - y0; e = y2 - y1; f = y0;
      g = 0; h = 0;
    } else {
      const dx1 = x1 - x2, dx2 = x3 - x2;
      const dy1 = y1 - y2, dy2 = y3 - y2;
      const den = dx1 * dy2 - dx2 * dy1;
      if (!den) throw new Error('degenerate quad');
      g = (sx * dy2 - dx2 * sy) / den;
      h = (dx1 * sy - sx * dy1) / den;
      a = x1 - x0 + g * x1;
      b = x3 - x0 + h * x3;
      c = x0;
      d = y1 - y0 + g * y1;
      e = y3 - y0 + h * y3;
      f = y0;
    }

    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const octx = out.getContext('2d');
    const sctx = srcCv.getContext('2d', { willReadFrequently: true });
    const sd = sctx.getImageData(0, 0, sw, sh).data;
    const imgData = octx.createImageData(W, H);
    const od = imgData.data;
    const maxIx = sw - 2 > 0 ? sw - 2 : 0;
    const maxIy = sh - 2 > 0 ? sh - 2 : 0;

    let o = 0;
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H;
      const bv = b * v + c;
      const ev = e * v + f;
      const hv = h * v + 1;
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        const den = g * u + hv;
        let px = (a * u + bv) / den - 0.5;
        let py = (d * u + ev) / den - 0.5;
        let ix = Math.floor(px), iy = Math.floor(py);
        const fx = px - ix, fy = py - iy;
        if (ix < 0) ix = 0; else if (ix > maxIx) ix = maxIx;
        if (iy < 0) iy = 0; else if (iy > maxIy) iy = maxIy;
        const r0 = (iy * sw + ix) * 4;
        const r1 = r0 + sw * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy, w11 = fx * fy;
        od[o] = sd[r0] * w00 + sd[r0 + 4] * w10 + sd[r1] * w01 + sd[r1 + 4] * w11;
        od[o + 1] = sd[r0 + 1] * w00 + sd[r0 + 5] * w10 + sd[r1 + 1] * w01 + sd[r1 + 5] * w11;
        od[o + 2] = sd[r0 + 2] * w00 + sd[r0 + 6] * w10 + sd[r1 + 2] * w01 + sd[r1 + 6] * w11;
        od[o + 3] = 255;
        o += 4;
      }
    }
    octx.putImageData(imgData, 0, 0);
    return out;
  }

  /* ---------------- 문서 보정(레벨 · 이진화) ---------------- */
  function enhancePixels(d, W, H, mode, mask) {
    const n = W * H;
    const gray = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      gray[i] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000;
    }
    if (mode === 'bw') { bradley(d, gray, W, H, mask); return; }

    const hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < n; i++) {
      if (mask && !mask[i]) continue;
      hist[gray[i]]++;
      total++;
    }
    if (!total) return;
    const clip = Math.max(1, Math.floor(total * 0.02));
    let acc = 0, a0 = 0, a1 = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= clip) { a0 = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= clip) { a1 = v; break; } }
    if (a1 - a0 < 24) return;
    const span = a1 - a0;
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) {
      const t = clamp((v - a0) / span, 0, 1);
      lut[v] = Math.round(255 * t);
    }
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      if (mask && !mask[i]) continue;
      d[p] = lut[d[p]];
      d[p + 1] = lut[d[p + 1]];
      d[p + 2] = lut[d[p + 2]];
    }
  }

  function bradley(d, gray, W, H, mask) {
    const w1 = W + 1;
    const integral = new Uint32Array(w1 * (H + 1));
    for (let y = 0; y < H; y++) {
      let rowSum = 0;
      const row = (y + 1) * w1;
      const prev = y * w1;
      const base = y * W;
      for (let x = 0; x < W; x++) {
        rowSum += gray[base + x];
        integral[row + x + 1] = integral[prev + x + 1] + rowSum;
      }
    }
    const r = Math.max(8, Math.round(Math.min(W, H) / 24));
    const keep = 0.86; // 국소 평균의 86%보다 어두우면 글자(검정)
    for (let y = 0; y < H; y++) {
      const y0 = y - r > 0 ? y - r : 0;
      const y1 = y + r < H - 1 ? y + r : H - 1;
      const rowTop = y0 * w1, rowBot = (y1 + 1) * w1;
      for (let x = 0; x < W; x++) {
        const x0 = x - r > 0 ? x - r : 0;
        const x1 = x + r < W - 1 ? x + r : W - 1;
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum = integral[rowBot + x1 + 1] - integral[rowTop + x1 + 1]
          - integral[rowBot + x0] + integral[rowTop + x0];
        const v = gray[y * W + x] * area <= sum * keep ? 0 : 255;
        const p = (y * W + x) * 4;
        if (mask && !mask[y * W + x]) continue;
        d[p] = d[p + 1] = d[p + 2] = v;
        d[p + 3] = 255;
      }
    }
  }

  window.ClaimCrop = {
    edit: edit,
    isOpen: () => S.active,
    modeLabel: (m) => MODE_LABEL[m] || ''
  };
})();
