/* ============================================================
   클레임메이트 · 문서 가장자리 조정 (v1.6.1)
   - 4점 원근 보정: 순수 Canvas 역 호모그래피 워프(외부 라이브러리 없음)
   - 자동 여백 맞춤: 축소 이미지에서 문서 경계를 찾아 네 꼭짓점을 자동 배치
     (그레이스케일 → 블러 → Otsu 이분할 → 최대 연결영역 → 볼록 껍질 → 최대면적 사각형 → 에지 스냅)
   - 90° 좌/우 회전, 보정 모드(원본 컬러 · 선명한 문서 · 흑백 스캔)
   - v1.10.3: 문서 보정을 국소 배경 정규화(그림자 제거) + 대비 곡선/Sauvola 로 교체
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

  const AUTO_KEY = 'claim.cropAuto';   // '자동 여백 맞춤' 기본값(ON) 저장
  const S = {
    active: false,
    queue: [], qi: 0, att: null,
    img: null, url: '', iw: 0, ih: 0,
    rot: 0, mode: 'original',
    pts: [], drag: null,
    W: 0, H: 0, dpr: 1,
    base: null, busy: false, hooks: null,
    auto: true, autoFound: false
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
  // 자동 감지에 실패했을 때의 안전한 여백(2%)
  const insetPts = (m) => [
    { x: m, y: m }, { x: 1 - m, y: m }, { x: 1 - m, y: 1 - m }, { x: m, y: 1 - m }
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

  /* ---------------- 자동 여백 맞춤: 문서 경계 감지 ---------------- */
  const AUTO_MIN_AREA = 0.15;   // 문서가 사진의 15%보다 작으면 신뢰하지 않는다
  const AUTO_MAX_AREA = 0.95;   // 95%를 넘으면 사진이 문서로 꽉 찬 것으로 보고 전체 영역을 쓴다
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  function grayOf(data, W, H) {
    const n = W * H, g = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      g[i] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
    }
    return g;
  }

  // 분리형 박스 블러(가장자리 값으로 패딩)
  function boxBlur(src, W, H, r) {
    const win = r * 2 + 1, tmp = new Float32Array(W * H), out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const row = y * W;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[row + clamp(k, 0, W - 1)];
      for (let x = 0; x < W; x++) {
        tmp[row + x] = sum / win;
        sum += src[row + clamp(x + r + 1, 0, W - 1)] - src[row + clamp(x - r, 0, W - 1)];
      }
    }
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[clamp(k, 0, H - 1) * W + x];
      for (let y = 0; y < H; y++) {
        out[y * W + x] = sum / win;
        sum += tmp[clamp(y + r + 1, 0, H - 1) * W + x] - tmp[clamp(y - r, 0, H - 1) * W + x];
      }
    }
    return out;
  }

  function otsuLevel(g) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) hist[clamp(Math.round(g[i]), 0, 255)]++;
    const total = g.length;
    let sum = 0;
    for (let v = 0; v < 256; v++) sum += v * hist[v];
    let wB = 0, sumB = 0, best = 128, bestVar = -1;
    for (let v = 0; v < 256; v++) {
      wB += hist[v];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += v * hist[v];
      const d = sumB / wB - (sum - sumB) / wF;
      const between = wB * wF * d * d;
      if (between > bestVar) { bestVar = between; best = v; }
    }
    return best;
  }

  // 4-연결 최대 연결영역의 라벨
  function biggestRegion(bin, W, H) {
    const n = W * H, label = new Int32Array(n), stack = new Int32Array(n);
    let best = 0, bestCount = 0, id = 0;
    for (let s = 0; s < n; s++) {
      if (!bin[s] || label[s]) continue;
      id++;
      let sp = 0, count = 0;
      stack[sp++] = s; label[s] = id;
      while (sp) {
        const p = stack[--sp];
        count++;
        const x = p % W;
        if (x > 0 && bin[p - 1] && !label[p - 1]) { label[p - 1] = id; stack[sp++] = p - 1; }
        if (x < W - 1 && bin[p + 1] && !label[p + 1]) { label[p + 1] = id; stack[sp++] = p + 1; }
        if (p >= W && bin[p - W] && !label[p - W]) { label[p - W] = id; stack[sp++] = p - W; }
        if (p + W < n && bin[p + W] && !label[p + W]) { label[p + W] = id; stack[sp++] = p + W; }
      }
      if (count > bestCount) { bestCount = count; best = id; }
    }
    return { label: label, id: best, count: bestCount };
  }

  // 고른 영역 안쪽의 구멍(글자·표)을 메운다
  function fillRegion(label, W, H, id) {
    const n = W * H, outside = new Uint8Array(n), stack = new Int32Array(n);
    let sp = 0;
    const push = (p) => { if (!outside[p] && label[p] !== id) { outside[p] = 1; stack[sp++] = p; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (sp) {
      const p = stack[--sp], x = p % W;
      if (x > 0) push(p - 1);
      if (x < W - 1) push(p + 1);
      if (p >= W) push(p - W);
      if (p + W < n) push(p + W);
    }
    const mask = new Uint8Array(n);
    let count = 0;
    for (let i = 0; i < n; i++) if (!outside[i]) { mask[i] = 1; count++; }
    return { mask: mask, count: count };
  }

  function borderPoints(mask, W, H) {
    const pts = [];
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const i = row + x;
        if (!mask[i]) continue;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
          !mask[i - 1] || !mask[i + 1] || !mask[i - W] || !mask[i + W]) pts.push([x, y]);
      }
    }
    return pts;
  }

  function convexHull(pts) {
    if (pts.length < 3) return [];
    const p = pts.slice().sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
      lower.push(q);
    }
    const upper = [];
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
      upper.push(q);
    }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  }

  // 껍질 안에서 넓이가 가장 큰 내접 사각형
  function maxAreaQuad(hull) {
    const m = hull.length;
    if (m < 4) return null;
    const tri2 = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    let best = null, bestA = 0;
    for (let i = 0; i < m; i++) {
      for (let k = i + 2; k < m; k++) {
        if (i === 0 && k === m - 1) continue;
        let bj = -1, aj = 0;
        for (let j = i + 1; j < k; j++) {
          const a = tri2(hull[i], hull[k], hull[j]);
          if (a > aj) { aj = a; bj = j; }
        }
        let bl = -1, al = 0;
        for (let l = k + 1; l < m + i; l++) {
          const a = tri2(hull[k], hull[i], hull[l % m]);
          if (a > al) { al = a; bl = l; }
        }
        if (bj >= 0 && bl >= 0) {
          const A = aj + al;
          if (A > bestA) { bestA = A; best = [hull[i], hull[bj], hull[k], hull[bl % m]]; }
        }
      }
    }
    return best;
  }

  // 꼭짓점을 좌상·우상·우하·좌하 순서로 정렬
  function orderQuad(q) {
    if (q.length !== 4) return null;
    const s = q.map((p) => p.x + p.y), d = q.map((p) => p.x - p.y);
    const at = (arr, fn) => arr.reduce((bi, v, i) => (fn(v, arr[bi]) ? i : bi), 0);
    const tl = at(s, (v, b) => v < b), br = at(s, (v, b) => v > b);
    const tr = at(d, (v, b) => v > b), bl = at(d, (v, b) => v < b);
    if (tl === br || tr === bl || tl === tr || tl === bl || br === tr || br === bl) return null;
    return [q[tl], q[tr], q[br], q[bl]];
  }

  function sobelMag(g, W, H) {
    const mag = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const i = row + x;
        const gx = (g[i - W + 1] + 2 * g[i + 1] + g[i + W + 1]) - (g[i - W - 1] + 2 * g[i - 1] + g[i + W - 1]);
        const gy = (g[i + W - 1] + 2 * g[i + W] + g[i + W + 1]) - (g[i - W - 1] + 2 * g[i - W] + g[i - W + 1]);
        mag[i] = Math.abs(gx) + Math.abs(gy);
      }
    }
    return mag;
  }

  function fitLine(pts) {
    if (pts.length < 3) return null;
    const fit = (list) => {
      let mx = 0, my = 0;
      list.forEach((p) => { mx += p.x; my += p.y; });
      mx /= list.length; my /= list.length;
      let sxx = 0, syy = 0, sxy = 0;
      list.forEach((p) => { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      return { px: mx, py: my, dx: Math.cos(ang), dy: Math.sin(ang) };
    };
    const l0 = fit(pts);
    const keep = pts.filter((p) => Math.abs((p.x - l0.px) * l0.dy - (p.y - l0.py) * l0.dx) <= 2.5);
    return fit(keep.length >= 6 ? keep : pts);
  }

  function lineCross(a, b) {
    const den = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(den) < 1e-6) return null;
    const t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / den;
    return { x: a.px + a.dx * t, y: a.py + a.dy * t };
  }

  // 추정한 네 변을 실제 에지에 붙인다(±3% 범위에서 가장 센 경사를 찾아 직선 재적합)
  function snapQuad(pts, mag, W, H) {
    const P = pts.map((p) => ({ x: p.x * W, y: p.y * H }));
    const reach = Math.max(2, Math.round(Math.min(W, H) * 0.03));
    const lines = [];
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 6) return null;
      const nx = -dy / len, ny = dx / len;
      const samples = [];
      for (let t = 0.12; t <= 0.881; t += 0.035) {
        const cx = a.x + dx * t, cy = a.y + dy * t;
        let bs = 0, bm = 0;
        for (let s = -reach; s <= reach; s++) {
          const x = Math.round(cx + nx * s), y = Math.round(cy + ny * s);
          if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
          const m = mag[y * W + x];
          if (m > bm) { bm = m; bs = s; }
        }
        if (bm >= 18) samples.push({ x: cx + nx * bs, y: cy + ny * bs });
      }
      if (samples.length < 10) return null;
      const ln = fitLine(samples);
      if (!ln) return null;
      lines.push(ln);
    }
    const Q = [];
    for (let i = 0; i < 4; i++) {
      const p = lineCross(lines[(i + 3) % 4], lines[i]);
      if (!p) return null;
      Q.push({ x: p.x / W, y: p.y / H });
    }
    for (let i = 0; i < 4; i++) {
      if (Math.hypot((Q[i].x - pts[i].x) * W, (Q[i].y - pts[i].y) * H) > reach * 2.2) return null;
    }
    if (!isConvex(Q)) return null;
    const a0 = quadArea(pts), a1 = quadArea(Q);
    if (!(a1 > a0 * 0.9 && a1 < a0 * 1.1)) return null;
    return Q;
  }

  // 사각형 변을 따라 서는 에지 세기 + 안팎 밝기 차이로 후보 점수
  function quadScore(q, g, mag, W, H) {
    const P = q.map((p) => ({ x: p.x * W, y: p.y * H }));
    let edge = 0, cnt = 0;
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      for (let t = 0.08; t <= 0.921; t += 0.06) {
        const x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
        if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
        edge += mag[y * W + x]; cnt++;
      }
    }
    if (!cnt) return -1;
    let inSum = 0, inCnt = 0, outSum = 0, outCnt = 0;
    for (let y = 1; y < H - 1; y += 3) {
      for (let x = 1; x < W - 1; x += 3) {
        if (pointInQuad(x / W, y / H, q)) { inSum += g[y * W + x]; inCnt++; }
        else { outSum += g[y * W + x]; outCnt++; }
      }
    }
    const contrast = (inCnt && outCnt) ? Math.abs(inSum / inCnt - outSum / outCnt) : 0;
    return edge / cnt + contrast * 0.6;
  }

  function pointInQuad(x, y, q) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const cr = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      const s = cr > 0 ? 1 : (cr < 0 ? -1 : 0);
      if (!s) continue;
      if (!sign) sign = s;
      else if (s !== sign) return false;
    }
    return true;
  }

  // 축소 이미지(긴 변 240~320px)에서 문서 네 꼭짓점을 찾는다
  function detectQuad(imgData, W, H) {
    const t0 = nowMs();
    const data = imgData && imgData.data ? imgData.data : imgData;
    if (!data || W < 16 || H < 16) return { ok: false, pts: insetPts(0.02) };
    const g = boxBlur(grayOf(data, W, H), W, H, 1);
    const lvl = otsuLevel(g);
    const mag = sobelMag(g, W, H);
    const total = W * H;
    let best = null;

    [true, false].forEach((bright) => {
      const bin = new Uint8Array(total);
      for (let i = 0; i < total; i++) bin[i] = (g[i] > lvl) === bright ? 1 : 0;
      const region = biggestRegion(bin, W, H);
      if (!region.id || region.count < total * 0.1) return;
      const filled = fillRegion(region.label, W, H, region.id);
      if (filled.count < total * AUTO_MIN_AREA) return;
      let hull = convexHull(borderPoints(filled.mask, W, H));
      if (hull.length < 4) return;
      if (hull.length > 96) {          // 껍질이 너무 촘촘하면 균등 샘플링(최대면적 탐색 비용 제한)
        const step = Math.ceil(hull.length / 96), thin = [];
        for (let i = 0; i < hull.length; i += step) thin.push(hull[i]);
        hull = thin;
      }
      const raw = maxAreaQuad(hull);
      if (!raw) return;
      const q = orderQuad(raw.map((p) => ({ x: p[0] / W, y: p[1] / H })));
      if (!q) return;
      const area = quadArea(q);
      if (!isConvex(q) || area < AUTO_MIN_AREA || area > AUTO_MAX_AREA) return;
      // 사각형이 영역을 덮어야 한다(너무 작으면 영역 안의 일부만 잡은 것)
      if (area * total < filled.count * 0.82) return;
      const sc = quadScore(q, g, mag, W, H);
      if (sc < 0) return;
      if (!best || sc > best.score) best = { pts: q, score: sc, area: area };
    });

    if (!best) return { ok: false, pts: insetPts(0.02), ms: Math.round(nowMs() - t0) };
    const snapped = snapQuad(best.pts, mag, W, H);
    const pts = snapped || best.pts;
    return { ok: true, pts: pts, area: quadArea(pts), snapped: !!snapped, ms: Math.round(nowMs() - t0) };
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
    el.btnAuto = $('#cropAutoFit');
    el.chkAuto = $('#cropAuto');
    el.tip = $('#cropTip');
    el.autoState = $('#cropAutoState');
    el.modes = $('#cropModes');
    el.ctx = el.canvas.getContext('2d');

    S.auto = loadAutoPref();
    if (el.chkAuto) el.chkAuto.checked = S.auto;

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
    if (el.btnAuto) el.btnAuto.addEventListener('click', () => runAuto(true));
    if (el.chkAuto) el.chkAuto.addEventListener('change', () => {
      S.auto = !!el.chkAuto.checked;
      saveAutoPref(S.auto);
      if (S.auto) runAuto(true);
      else updateAutoState();
    });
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

  /* ---------------- 자동 여백 맞춤: 화면 연결 ---------------- */
  function loadAutoPref() {
    try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch (e) { return true; }
  }
  function saveAutoPref(on) {
    try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch (e) { /* 저장 실패는 무시 */ }
  }
  function updateAutoState(msg) {
    if (!el.autoState) return;
    if (msg) { el.autoState.textContent = msg; el.autoState.dataset.state = 'ok'; return; }
    el.autoState.textContent = S.auto ? (S.autoFound ? '자동 감지됨' : '테두리 자동') : '직접 맞춤';
    el.autoState.dataset.state = S.auto ? (S.autoFound ? 'ok' : 'idle') : 'off';
  }

  // 감지에 쓰는 축소 캔버스(회전 반영, 긴 변 300px)
  function smallSource(maxSide) {
    const swap = S.rot % 180 !== 0;
    const rw = swap ? S.ih : S.iw;
    const rh = swap ? S.iw : S.ih;
    const s = Math.min(1, maxSide / Math.max(rw, rh));
    const w = Math.max(1, Math.round(rw * s));
    const h = Math.max(1, Math.round(rh * s));
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'medium';
    drawRotated(c, w, h, S.rot);
    return cv;
  }

  function runAuto(announce) {
    if (!S.active || !S.img || S.busy) return;
    let res = null;
    try {
      const cv = smallSource(300);
      const id = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height);
      res = detectQuad(id, cv.width, cv.height);
    } catch (e) { res = null; }
    if (res && res.ok) {
      S.pts = res.pts;
      S.autoFound = true;
      updateAutoState('자동 감지됨');
      if (el.tip) el.tip.textContent = '문서 테두리를 자동으로 잡았습니다 · 핸들로 미세 조정하세요';
      if (announce) toast('문서 테두리를 자동으로 맞췄습니다.');
    } else {
      S.pts = insetPts(0.02);
      S.autoFound = false;
      updateAutoState('테두리 못 찾음');
      if (el.tip) el.tip.textContent = '문서 테두리를 찾지 못했습니다 · 핸들로 직접 맞춰 주세요';
      if (announce) toast('문서 테두리를 찾지 못해 전체 영역으로 두었습니다.');
    }
    if (S.mode !== 'original') buildShown();
    paint();
    placeHandles();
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
    S.autoFound = false;
    updateHud();
    updateAutoState();
    setMode(S.mode, true);
    const src = att.origFile || att.file;
    loadImage(src).then(() => {
      if (!S.active || S.att !== att) return;
      S.iw = S.img.naturalWidth || S.img.width;
      S.ih = S.img.naturalHeight || S.img.height;
      if (!S.iw || !S.ih) throw new Error('empty');
      S.pts = fullPts();
      layout();
      // 자동 여백 맞춤이 켜져 있으면 문서 테두리를 찾아 네 꼭짓점을 옮긴다
      if (S.auto) setTimeout(() => { if (S.active && S.att === att) runAuto(false); }, 30);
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
    S.autoFound = false;
    updateAutoState();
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

  /* ---------------- 문서 보정(그림자 제거 · 대비 · 이진화) --------------
     v1.10.3 — 모바일팩스 수준 문서 보정.
      1) 종이 '밝기' 지도를 국소 추정한다:
           블록 휘도 평균 → 가까운 최대값(반경 3칸, 가는 글자·표 선 제거)
           + 먼 평균(반경 10칸, 큰 검정 덩어리·도장은 주변 종이로 메움)
           → 둘 중 밝은 쪽 → 쌍선형 업샘플.
      2) 화소 ÷ 종이 밝기 × 255 로 조명을 없앤다(한 배율 → 도장·색 인쇄의 색조 유지).
      3) 종이색이 노랗거나 푸르면 전역 화이트밸런스로 중성 흰색에 맞춘다.
      4) 종이 대비 55% 아래는 검정, 97% 이상은 순백으로 펴는 대비 곡선 + 약한 언샤프.
      5) 흑백 스캔은 같은 정규화 위에 Sauvola 적응 이진화(창 평균·표준편차).
     전역 히스토그램 스트레치와 달리 화소마다 자기 주변 종이를 기준으로 삼으므로
     그림자 진 쪽이 시커멓게 뭉개지지 않고, 배경은 순백으로 날아간다.
  */
  const BG_FLOOR = 10;     // 종이 밝기 하한 — 이보다 어두우면 복구 불가로 본다
  const GAIN_MAX = 20;     // 최대 증폭(아주 어두운 그림자에서 잡음이 폭주하지 않게)
  const TONE_LO = 0.55;    // 종이 밝기의 55%보다 어두우면 잉크(검정)
  const TONE_HI = 0.97;    // 97% 이상은 순백
  const SHARP_AMT = 0.35;  // 언샤프 세기(작은 글씨·가는 선 보존)
  const NEAR_R = 3;        // 가까운 배경 반경(격자 칸) ≈ 화면 24~96px
  const FAR_R = 10;        // 먼 배경 반경(격자 칸) ≈ 화면 80~320px
  const FAR_FLOOR = 0.85;  // 먼 배경은 이 비율까지만 신뢰(그림자 그라데이션 보호)
  const BW_MIN_T = 90;     // 흑백 스캔 임계값 하한(균일한 검정 덩어리 보존)

  function enhancePixels(d, W, H, mode, mask) {
    const n = W * H;
    if (!n || W < 2 || H < 2) return;
    const B = buildBackground(d, W, H);
    const gw = B.gw, gh = B.gh, step = B.step, plane = B.plane;

    // x축 보간 계수는 한 번만
    const gx0 = new Int32Array(W), gx1 = new Int32Array(W), gxf = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let g = x / step - 0.5;
      if (g < 0) g = 0; else if (g > gw - 1) g = gw - 1;
      const i0 = Math.floor(g);
      gx0[x] = i0;
      gx1[x] = Math.min(i0 + 1, gw - 1);
      gxf[x] = g - i0;
    }

    const lum = new Uint8ClampedArray(n);
    const bgL = new Uint8Array(n);
    let pR = 0, pG = 0, pB = 0, pN = 0;   // 종이색 합(화이트밸런스용)

    // 1) 종이 밝기로 나눠 조명 제거 + 휘도 저장 + 종이색 표본 누적
    for (let y = 0; y < H; y++) {
      let gy = y / step - 0.5;
      if (gy < 0) gy = 0; else if (gy > gh - 1) gy = gh - 1;
      const j0 = Math.floor(gy), jf = gy - j0, j1 = Math.min(j0 + 1, gh - 1);
      const r0 = j0 * gw, r1 = j1 * gw;
      const w00 = 1 - jf, w01 = jf;
      const row = y * W, dp = row * 4;
      for (let x = 0; x < W; x++) {
        const a0 = gx0[x], a1 = gx1[x], f = gxf[x], g0 = 1 - f;
        const q00 = g0 * w00, q10 = f * w00, q01 = g0 * w01, q11 = f * w01;
        let bg = plane[r0 + a0] * q00 + plane[r0 + a1] * q10 + plane[r1 + a0] * q01 + plane[r1 + a1] * q11;
        if (bg < BG_FLOOR) bg = BG_FLOOR;
        let g2 = 255 / bg;
        if (g2 > GAIN_MAX) g2 = GAIN_MAX;
        const p = dp + x * 4;
        const nr = d[p] * g2, ng = d[p + 1] * g2, nb = d[p + 2] * g2;
        const i = row + x;
        bgL[i] = bg > 255 ? 255 : bg;
        const l = nr * 0.299 + ng * 0.587 + nb * 0.114;
        lum[i] = l > 255 ? 255 : l;
        if (l > 200) { pR += nr; pG += ng; pB += nb; pN++; }
        if (!mask || mask[i]) {
          d[p] = nr > 255 ? 255 : nr;
          d[p + 1] = ng > 255 ? 255 : ng;
          d[p + 2] = nb > 255 ? 255 : nb;
        }
      }
    }

    // 2) 화이트밸런스 — 종이 표본이 충분할 때만(색조는 유지, 종이만 중성 흰색으로)
    let wr = 1, wg = 1, wb = 1;
    if (pN > 500) {
      wr = clamp(255 / Math.max(1, pR / pN), 0.85, 1.25);
      wg = clamp(255 / Math.max(1, pG / pN), 0.85, 1.25);
      wb = clamp(255 / Math.max(1, pB / pN), 0.85, 1.25);
      const wl = 0.299 * wr + 0.587 * wg + 0.114 * wb;
      for (let i = 0; i < n; i++) {
        const v = lum[i] * wl;
        lum[i] = v > 255 ? 255 : v;
      }
    }

    if (mode === 'bw') { sauvola(d, lum, bgL, W, H, mask, wr, wg, wb); return; }
    sharpenTone(d, lum, bgL, W, H, mask, wr, wg, wb);
  }

  // 종이 밝기 지도: 블록 휘도 평균 → (가까운 최대값 ↔ 먼 평균) → 격자
  function buildBackground(d, W, H) {
    const step = clamp(Math.round(Math.min(W, H) / 120), 4, 16);
    const gw = Math.max(2, Math.ceil(W / step)), gh = Math.max(2, Math.ceil(H / step));
    const cn = gw * gh;
    const mean = new Float32Array(cn), cnt = new Float32Array(cn);
    for (let y = 0; y < H; y++) {
      const row = y * W * 4, by = Math.min(gh - 1, (y / step) | 0);
      for (let x = 0; x < W; x++) {
        const p = row + x * 4, bi = by * gw + Math.min(gw - 1, (x / step) | 0);
        mean[bi] += d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114;
        cnt[bi]++;
      }
    }
    for (let i = 0; i < cn; i++) mean[i] /= (cnt[i] || 1);
    const near = smooth3(maxFilter3(mean, gw, gh, NEAR_R), gw, gh);
    const far = boxBlurGrid(mean, gw, gh, FAR_R);
    for (let i = 0; i < cn; i++) {
      const fv = far[i] * FAR_FLOOR;
      if (fv > near[i]) near[i] = fv;
    }
    return { plane: near, gw: gw, gh: gh, step: step };
  }

  function maxFilter3(src, gw, gh, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      for (let x = 0; x < gw; x++) {
        let m = 0;
        for (let k = -r; k <= r; k++) {
          let xx = x + k; if (xx < 0) xx = 0; else if (xx > gw - 1) xx = gw - 1;
          const v = src[row + xx]; if (v > m) m = v;
        }
        tmp[row + x] = m;
      }
    }
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let m = 0;
        for (let k = -r; k <= r; k++) {
          let yy = y + k; if (yy < 0) yy = 0; else if (yy > gh - 1) yy = gh - 1;
          const v = tmp[yy * gw + x]; if (v > m) m = v;
        }
        out[y * gw + x] = m;
      }
    }
    return out;
  }

  function smooth3(src, gw, gh) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      for (let x = 0; x < gw; x++) {
        const a = src[row + (x > 0 ? x - 1 : 0)];
        const b = src[row + x];
        const c = src[row + (x < gw - 1 ? x + 1 : gw - 1)];
        tmp[row + x] = (a + b + c) / 3;
      }
    }
    for (let y = 0; y < gh; y++) {
      const up = (y > 0 ? y - 1 : 0) * gw, dn = (y < gh - 1 ? y + 1 : gh - 1) * gw, cur = y * gw;
      for (let x = 0; x < gw; x++) out[cur + x] = (tmp[up + x] + tmp[cur + x] + tmp[dn + x]) / 3;
    }
    return out;
  }

  // 격자에서의 큰 반경 박스 블러(가장자리 값으로 패딩)
  function boxBlurGrid(src, gw, gh, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    const win = r * 2 + 1;
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[row + clamp(k, 0, gw - 1)];
      for (let x = 0; x < gw; x++) {
        tmp[row + x] = sum / win;
        sum += src[row + clamp(x + r + 1, 0, gw - 1)] - src[row + clamp(x - r, 0, gw - 1)];
      }
    }
    for (let x = 0; x < gw; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[clamp(k, 0, gh - 1) * gw + x];
      for (let y = 0; y < gh; y++) {
        out[y * gw + x] = sum / win;
        sum += tmp[clamp(y + r + 1, 0, gh - 1) * gw + x] - tmp[clamp(y - r, 0, gh - 1) * gw + x];
      }
    }
    return out;
  }

  // 대비 곡선 + 약한 언샤프(3x3 평균 기준). 깊은 그림자는 잡음을 눌러 평탄하게.
  function sharpenTone(d, lum, bgL, W, H, mask, wr, wg, wb) {
    const span = TONE_HI - TONE_LO;
    let hPrev = new Float32Array(W), hCur = new Float32Array(W), hNext = new Float32Array(W);
    const hblur = (y, out) => {
      const yy = y < 0 ? 0 : (y > H - 1 ? H - 1 : y);
      const row = yy * W;
      for (let x = 0; x < W; x++) {
        const a = lum[row + (x > 0 ? x - 1 : 0)];
        const b = lum[row + x];
        const c = lum[row + (x < W - 1 ? x + 1 : W - 1)];
        out[x] = (a + b + c) / 3;
      }
    };
    hblur(0, hPrev); hblur(0, hCur); hblur(1, hNext);

    for (let y = 0; y < H; y++) {
      if (y > 0) {
        const t = hPrev; hPrev = hCur; hCur = hNext; hNext = t;
        hblur(y + 1, hNext);
      }
      const row = y * W, dp = row * 4;
      for (let x = 0; x < W; x++) {
        const i = row + x;
        if (mask && !mask[i]) continue;
        const l = lum[i];
        const b = (hPrev[x] + hCur[x] + hNext[x]) / 3;
        const bg = bgL[i] < BG_FLOOR ? BG_FLOOR : bgL[i];
        let gain = 255 / bg;
        if (gain > GAIN_MAX) gain = GAIN_MAX;
        let wsh = (gain - 4) / 8;
        if (wsh < 0) wsh = 0; else if (wsh > 1) wsh = 1;
        const e = l + (b - l) * wsh * 0.85;          // 복구가 어려운 영역의 잡음 억제
        let s = e + SHARP_AMT * (e - b);             // 약한 언샤프
        if (s < 0) s = 0; else if (s > 255) s = 255;
        let t = (s / 255 - TONE_LO) / span;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const k = s > 0.5 ? (t * 255) / s : t * 255;
        const p = dp + x * 4;
        let r = d[p] * wr * k, g = d[p + 1] * wg * k, bl = d[p + 2] * wb * k;
        let ww = (bg - 16) / 12;                     // 거의 검은 그림자 → 흰 종이로
        if (ww < 1) {
          if (ww < 0) ww = 0;
          const wv = 255 * (1 - ww);
          r = r * ww + wv; g = g * ww + wv; bl = bl * ww + wv;
        }
        d[p] = r > 255 ? 255 : r;
        d[p + 1] = g > 255 ? 255 : g;
        d[p + 2] = bl > 255 ? 255 : bl;
      }
    }
  }

  // Sauvola 적응 이진화 — 창 안 평균·표준편차로 임계값을 정한다(그림자·얼룩에 강함)
  function sauvola(d, lum, bgL, W, H, mask, wr, wg, wb) {
    const span = TONE_HI - TONE_LO;
    // 대비 곡선만 먼저 적용(임계값이 종이/잉크 기준이 되도록)
    for (let i = 0, n = W * H; i < n; i++) {
      let t = (lum[i] / 255 - TONE_LO) / span;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      lum[i] = t * 255;
    }
    const r = clamp(Math.round(Math.min(W, H) / 40), 8, 40);
    const kk = 0.26, RR = 128;
    const colSum = new Float64Array(W), colSq = new Float64Array(W);
    for (let y = 0; y < H; y++) {
      const addY = y + r, remY = y - r - 1;
      if (addY < H) {
        const rw = addY * W;
        for (let x = 0; x < W; x++) { const v = lum[rw + x]; colSum[x] += v; colSq[x] += v * v; }
      }
      if (remY >= 0) {
        const rw = remY * W;
        for (let x = 0; x < W; x++) { const v = lum[rw + x]; colSum[x] -= v; colSq[x] -= v * v; }
      }
      const top = y - r < 0 ? 0 : y - r;
      const bot = y + r > H - 1 ? H - 1 : y + r;
      const areaY = bot - top + 1;
      const xr = r > W - 1 ? W - 1 : r;
      let sum = 0, sq = 0;
      for (let x = 0; x <= xr; x++) { sum += colSum[x]; sq += colSq[x]; }
      const row = y * W, dp = row * 4;
      for (let x = 0; x < W; x++) {
        const xa = x - r < 0 ? 0 : x - r;
        const xb = x + r > W - 1 ? W - 1 : x + r;
        const area = (xb - xa + 1) * areaY;
        const mean = sum / area;
        let varr = sq / area - mean * mean;
        if (varr < 0) varr = 0;
        const std = Math.sqrt(varr);
        let T = mean * (1 + kk * (std / RR - 1));
        if (T < BW_MIN_T) T = BW_MIN_T;          // 균일하게 어두운 덩어리(도장·QR) 보존
        const i = row + x;
        const addX = x + r + 1, remX = x - r;
        if (addX < W) { sum += colSum[addX]; sq += colSq[addX]; }
        if (remX >= 0) { sum -= colSum[remX]; sq -= colSq[remX]; }
        if (mask && !mask[i]) continue;
        const v = bgL[i] < 16 ? 255 : (lum[i] < T ? 0 : 255);
        const p = dp + x * 4;
        d[p] = d[p + 1] = d[p + 2] = v;
        d[p + 3] = 255;
      }
    }
  }

  window.ClaimCrop = {
    edit: edit,
    isOpen: () => S.active,
    modeLabel: (m) => MODE_LABEL[m] || '',
    // 검증용: 임의의 ImageData에서 문서 경계 감지만 따로 돌린다
    detect: (imgData, w, h) => detectQuad(imgData, w, h),
    // 검증용: 임의의 ImageData에 문서 보정(그림자 제거·이진화)만 따로 돌린다
    enhance: (imgData, w, h, mode) => enhancePixels(imgData.data, w, h, mode)
  };
})();
