/* ============================================================
   클레임메이트 · 문서 가장자리 조정 (v1.6.1)
   - 4점 원근 보정: 순수 Canvas 역 호모그래피 워프(외부 라이브러리 없음)
   - 자동 여백 맞춤: 축소 이미지에서 문서 경계를 찾아 네 꼭짓점을 자동 배치
     (그레이스케일 → 블러 → Otsu 이분할 → 최대 연결영역 → 볼록 껍질 → 최대면적 사각형 → 에지 스냅)
   - 90° 좌/우 회전, 보정 모드(원본 컬러 · 선명한 문서 · 흑백 스캔)
   - v1.10.3: 문서 보정을 국소 배경 정규화(그림자 제거) + 대비 곡선/Sauvola 로 교체
   - v1.10.4: 종이 바탕 완전 순백 클리핑(1비트 팩스 대응) + 먼지 점 제거,
              자동 감지한 사각형을 종이 안쪽으로 당겨 검은 띠 제거
   - v1.12.1: 팩스 화질 — 해상도 상한 1800→2600px, 잉크 곡선을 '획 굵기 보존'
              (94.5%→62% 선형 + 50% 지점 고정 S자 강조)으로 교체, 흑백 컷 88%→78%
   - v1.12.2: 보정 결과를 JPEG(0.95) 대신 무손실 PNG 로 저장 — 팩스가 1비트로 바꿀 때
              JPEG 블록 잡음이 글자 주변 점으로 뭉개지지 않는다(색이 거의 없으면 회색조 1채널)
   - v1.14.3: 흰 바탕 위 흰 종이(스캔·캡처)에서 표 안쪽 테두리를 종이 경계로 오인해
              제목·등록번호·서명을 잘라 먹던 문제 — 감지 사각형 밖에 글자가 남아 있으면
              사진 전체를 문서로 잡는다
   - v1.14.4: 종이가 사진을 꽉 채운 사진(가장 흔한 휴대폰 촬영)에서 밝은 영역이 화면의
              95%를 넘으면 후보에서 버려져 감지 실패 → 안쪽 표를 잡던 문제를 고침.
              밝은 영역이 사진을 덮으면 곧바로 사진 전체를 문서로 본다.
              또 사각형 네 변 바깥이 종이 색이고 그 위에 글자가 있으면(위를 12% 넘게
              잘라 먹은 경우 포함) 사진 전체로 되돌린다.
   - Pointer Events + touch-action:none → 마우스·터치 동시 지원
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const MAX_SRC = 3200;   // 워프에 쓰는 원본의 최대 긴 변(px) — 결과(2600)보다 크게 두어 한 번만 줄인다
  const MAX_OUT = 2600;   // 결과 JPEG의 최대 긴 변(px) — A4 폭 210mm에 220dpi 수준
  const MIN_OUT = 480;    // 너무 작은 영역을 골라도 이만큼은 확보
  const MODES = ['original', 'sharp', 'bw'];
  const MODE_LABEL = { original: '원본 컬러', sharp: '선명한 문서', bw: '흑백 스캔' };

  const AUTO_KEY = 'claim.cropAuto';   // '자동 여백 맞춤' 기본값(ON) 저장
  const VERSION = '1.14.4';            // 모달에 표시 — 브라우저에 옛 파일이 남았는지 눈으로 확인
  const S = {
    active: false,
    queue: [], qi: 0, att: null,
    img: null, url: '', iw: 0, ih: 0,
    rot: 0, mode: 'sharp',   // v1.10.4 — 팩스용 기본값을 '선명한 문서'로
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

  /* 자동 감지한 사각형을 실제 종이 안쪽으로 당긴다 (v1.10.4)
     사진 가장자리의 어두운 책상·그림자가 네 변에 조금이라도 걸치면
     보정 뒤에 검은 띠·얼룩으로 남아 팩스에서 검게 뭉개진다.
     네 변을 각각 안쪽으로 훑어 '종이'가 시작되는 거리를 재고,
     변을 그만큼 평행 이동한 뒤 다시 교점을 잡는다(변의 기울기는 그대로 두어
     표가 비뚤어지지 않는다). 이미 종이 안쪽이면 아주 조금(0.4%)만 들어간다. */
  function shrinkToPaper(q, g, W, H) {
    const P = q.map((p) => ({ x: p.x * W, y: p.y * H }));
    const paper = percentile(g, 0.8);
    if (paper < 40) return null;
    const thr = paper * 0.68;
    const maxShift = Math.max(6, Math.round(Math.min(W, H) * 0.08));
    const cap = Math.max(2, Math.round(Math.min(W, H) * 0.025));   // 한 변이 움직이는 한계
    const inset = Math.max(1, Math.round(Math.min(W, H) * 0.004));
    const cx = (P[0].x + P[1].x + P[2].x + P[3].x) / 4;
    const cy = (P[0].y + P[1].y + P[2].y + P[3].y) / 4;
    const lines = [];
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 8) return null;
      const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len;
      let nx = -dy, ny = dx;
      if ((cx - a.x) * nx + (cy - a.y) * ny < 0) { nx = -nx; ny = -ny; }   // 안쪽 방향
      const found = [];
      for (let t = 0.04; t <= 0.961; t += 0.02) {
        const sx = a.x + dx * len * t, sy = a.y + dy * len * t;
        for (let s = 0; s <= maxShift; s++) {
          const px = Math.round(sx + nx * s), py = Math.round(sy + ny * s);
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          if (g[py * W + px] >= thr) { found.push(s); break; }
        }
      }
      let shift = 0;                       // 이미 종이 안쪽이면 그대로 둔다(글자를 자르지 않게)
      if (found.length >= 10) {
        found.sort((m, n) => m - n);
        const p80 = found[Math.min(found.length - 1, Math.floor(found.length * 0.8))];
        if (p80 > 0) shift = Math.min(p80 + inset, cap);
      }
      lines.push({ px: a.x + nx * shift, py: a.y + ny * shift, dx: dx, dy: dy });
    }
    const out = [];
    for (let i = 0; i < 4; i++) {
      const p = lineCross(lines[(i + 3) % 4], lines[i]);
      if (!p) return null;
      out.push({ x: p.x / W, y: p.y / H });
    }
    if (!isConvex(out)) return null;
    const a0 = quadArea(q), a1 = quadArea(out);
    if (!(a1 > a0 * 0.72 && a1 < a0 * 1.01)) return null;
    return out;
  }

  /* 감지한 사각형 바로 '밖'에 글자(잉크)가 남아 있는지 (v1.14.3)
     흰 바탕 위의 흰 종이 — 스캔·캡처·PC 화면 캡처 — 는 종이 경계가 보이지 않아
     표의 안쪽 테두리를 종이 경계로 잡기 쉽다. 그러면 제목('수술확인서')·등록번호·
     서명 같은 글자를 잘라 먹고, 표 비율로 늘어나 글씨까지 퍼진다.
     사각형 밖에 '밝은 바탕 위의 잉크 덩어리'가 있으면 이 사진은 문서가 사진보다
     크거나(여백까지 흰색) 종이 경계가 없는 것이므로 사진 전체를 문서로 본다. */
  function quadEdgeDist(x, y, q) {
    let best = 9;
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1e-9;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
      if (d < best) best = d;
    }
    return best;
  }

  function contentOutsideQuad(q, g, W, H) {
    const paper = percentile(g, 0.9);
    if (paper < 60) return 0;
    const inkThr = Math.max(55, paper * 0.72);    // 그림자·얇은 획까지 '글자'로 본다(완화)
    const bgThr = paper * 0.86;                   // 셀 배경(75백분위)이 이보다 밝으면 '종이 위'
    const cell = Math.max(4, Math.round(Math.min(W, H) / 30));
    const band = (cell / Math.min(W, H)) * 1.1;   // 사각형 변에 걸친 테두리 선은 빼고 본다
    let hits = 0;
    for (let gy = 0; gy + cell <= H; gy += cell) {
      for (let gx = 0; gx + cell <= W; gx += cell) {
        const cx = (gx + cell / 2) / W, cy = (gy + cell / 2) / H;
        if (pointInQuad(cx, cy, q)) continue;
        if (quadEdgeDist(cx, cy, q) < band) continue;
        let ink = 0, n = 0;
        const vals = [];
        for (let y = gy; y < gy + cell; y++) {
          const row = y * W;
          for (let x = gx; x < gx + cell; x++) {
            const v = g[row + x];
            vals.push(v);
            n++;
            if (v < inkThr) ink++;
          }
        }
        if (!n) continue;
        // 셀 평균이 아니라 75백분위(배경)를 본다 — 그림자가 진 종이 위 글자도 놓치지 않게
        vals.sort((a, b) => a - b);
        const bg = vals[Math.min(n - 1, Math.floor(n * 0.75))];
        if (ink >= Math.max(2, n * 0.03) && bg >= bgThr) hits++;
      }
    }
    return hits;
  }

  /* 감지 사각형의 네 변 '바깥'이 종이이고 그 위에 글자·도장이 있는지 (v1.14.4)
     종이가 사진보다 커서 사진 밖으로 이어지는 사진 — 특히 위쪽 제목('수술확인서')·
     등록번호·직인을 잘라 먹었을 때 — 변마다 바깥 5% 띠를 훑어 종이 색 비율과
     잉크 비율을 잰다. 종이 위에 글자가 있으면 사각형이 종이 안쪽 선을 잡은 것이다. */
  function paperBeyondQuad(q, g, W, H) {
    const paper = percentile(g, 0.9);
    if (paper < 60) return false;
    const inkThr = Math.max(55, paper * 0.70);
    const paperThr = paper * 0.86;
    const band = Math.max(2, Math.round(Math.min(W, H) * 0.05));   // 변에서 5% 바깥까지
    const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
    const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    const topCut = Math.min(q[0].y, q[1].y);
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const dx = (b.x - a.x) * W, dy = (b.y - a.y) * H;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len, ny = dx / len;
      if ((cx - a.x) * nx + (cy - a.y) * ny > 0) { nx = -nx; ny = -ny; }   // 바깥 방향(중심 반대)
      let paperN = 0, inkN = 0, n = 0;
      for (let t = 0.1; t <= 0.9; t += 0.05) {
        const bx = (a.x + (b.x - a.x) * t) * W, by = (a.y + (b.y - a.y) * t) * H;
        for (let s = 1; s <= band; s++) {
          const x = Math.round(bx + nx * s), y = Math.round(by + ny * s);
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const v = g[y * W + x];
          n++;
          if (v >= paperThr) paperN++;
          if (v < inkThr) inkN++;
        }
      }
      if (!n) continue;
      const paperFrac = paperN / n, inkFrac = inkN / n;
      // 변 바깥이 종이이고 그 위에 글자·도장이 있으면 → 종이를 잘라 먹은 것
      if (paperFrac >= 0.55 && inkFrac >= 0.02) return true;
      // 위쪽 변: 위를 12% 넘게 잘랐는데 바깥이 종이 색이면 종이가 이어지는 사진
      if (i === 0 && topCut >= 0.12 && paperFrac >= 0.5) return true;
    }
    return false;
  }

  /* 사진 전체 프레임 — 다만 가장자리에 붙은 얇은 검은 선(종이 경계 그림자)은 지운다 (v1.14.4)
     팩스는 그런 선을 진한 검정으로 굻어 문서 위에 줄을 그은 것처럼 보인다.
     변마다 바로 안쪽이 어두운 화소 비율을 재, 그 선이 끝나는 곳 + 1px 까지만 들어간다(최대 2%). */
  function framePts(g, W, H) {
    const base = 0.002;
    const paper = percentile(g, 0.9);
    if (paper < 60) return insetPts(base);
    const cap = Math.max(2, Math.round(Math.min(W, H) * 0.008));   // 변마다 최대 0.8%까지만
    const y0 = Math.round(H * 0.08), y1 = Math.round(H * 0.92);
    const x0 = Math.round(W * 0.08), x1 = Math.round(W * 0.92);
    const med = (arr) => { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
    const colMed = (x) => { const a = []; for (let y = y0; y <= y1; y += 2) a.push(g[y * W + x]); return med(a); };
    const rowMed = (y) => { const a = []; for (let x = x0; x <= x1; x += 2) a.push(g[y * W + x]); return med(a); };
    const band = (get, plateau) => {
      let d = 0;
      while (d < cap && get(d) < plateau - 15) d++;
      return d;
    };
    const plateau = (arr) => med(arr.slice(0, arr.length));
    const cols = []; for (let x = 0; x < Math.min(W, cap + 16); x++) cols.push(colMed(x));
    const rowsT = []; for (let y = 0; y < Math.min(H, cap + 16); y++) rowsT.push(rowMed(y));
    const rowsB = []; for (let y = 0; y < Math.min(H, cap + 16); y++) rowsB.push(rowMed(H - 1 - y));
    const colsR = []; for (let x = 0; x < Math.min(W, cap + 16); x++) colsR.push(colMed(W - 1 - x));
    const inner = (arr) => med(arr.slice(Math.min(arr.length - 1, cap + 2)));   // 안쪽 기준 밝기
    const pad = 1;
    const edge = (d) => (d > 0 ? d + pad : 0);
    const l = edge(band((s) => cols[s], inner(cols)));
    const r = edge(band((s) => colsR[s], inner(colsR)));
    const t = edge(band((s) => rowsT[s], inner(rowsT)));
    const b = edge(band((s) => rowsB[s], inner(rowsB)));
    const px = Math.max(0, Math.round(base * W));
    const py = Math.max(0, Math.round(base * H));
    // 선을 지우느라 들어간 변은 기본 여백을 다시 더하지 않는다(사진을 최대한 살린다)
    const L = l > 0 ? l : px, R = r > 0 ? r : px;
    const T = t > 0 ? t : py, B = b > 0 ? b : py;
    return [
      { x: L / W, y: T / H },
      { x: (W - 1 - R) / W, y: T / H },
      { x: (W - 1 - R) / W, y: (H - 1 - B) / H },
      { x: L / W, y: (H - 1 - B) / H }
    ];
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
    let fillsFrame = false;      // 밝은(종이) 영역이 사진을 거의 다 덮음

    // 사진 전체를 문서로 돌려주는 결과 — 가장자리에 걸친 얇은 검은 선·그림자만 살짝 당긴다
    const frameResult = (extra) => {
      const full = framePts(g, W, H);
      return Object.assign({
        ok: true, pts: full, area: quadArea(full), frame: true,
        ms: Math.round(nowMs() - t0)
      }, extra || {});
    };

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
      if (!isConvex(q) || area < AUTO_MIN_AREA) return;
      if (area > AUTO_MAX_AREA) {
        // 화면을 95% 넘게 덮는 '밝은' 영역 = 종이가 사진을 꽉 채운 사진(휴대폰 촬영 대부분).
        // 이걸 버리면 남은 어두운 후보(표 선·그림자)가 안쪽 표를 문서로 잡는다(v1.14.3 이전 증상).
        if (bright) fillsFrame = true;
        return;
      }
      // 사각형이 영역을 덮어야 한다(너무 작으면 영역 안의 일부만 잡은 것)
      if (area * total < filled.count * 0.82) return;
      // 반대로 사각형이 영역보다 훨씬 크면 영역과 무관한 후보(그림자·표 선의 볼록껍질)
      if (area * total > filled.count * 1.6) return;
      const sc = quadScore(q, g, mag, W, H);
      if (sc < 0) return;
      if (!best || sc > best.score) best = { pts: q, score: sc, area: area };
    });

    if (!best) {
      if (fillsFrame) return frameResult({ content: 0, reason: 'fill' });
      return { ok: false, pts: insetPts(0.02), ms: Math.round(nowMs() - t0) };
    }
    const snapped = snapQuad(best.pts, mag, W, H);
    let pts = snapped || best.pts;
    const inner = shrinkToPaper(pts, g, W, H);   // 어두운 책상·그림자가 걸치지 않게 안쪽으로
    if (inner) pts = inner;
    // 사각형 밖에 글자가 남아 있으면 안쪽 선을 종이 경계로 오인한 것 — 사진 전체를 문서로
    const outside = contentOutsideQuad(pts, g, W, H);
    const beyond = paperBeyondQuad(pts, g, W, H);
    if (fillsFrame || quadArea(pts) >= 0.9 || outside >= 2 || beyond) {
      return frameResult({ snapped: !!snapped, content: outside, reason: fillsFrame ? 'fill' : (beyond ? 'beyond' : (outside >= 2 ? 'outside' : 'area')) });
    }
    return { ok: true, pts: pts, area: quadArea(pts), snapped: !!snapped, content: outside, ms: Math.round(nowMs() - t0) };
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
    el.ver = $('#cropVer');
    if (el.ver) el.ver.textContent = 'v' + VERSION;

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
      if (el.tip) el.tip.textContent = res.frame
        ? '흰 바탕이라 사진 전체를 문서로 잡았습니다 · 핸들로 미세 조정하세요'
        : '문서 테두리를 자동으로 잡았습니다 · 핸들로 미세 조정하세요';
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

  /* ---------------- 무손실 PNG (보정 결과 저장용) ----------------
     v1.12.2 — JPEG 0.95 는 눈으로는 깨끗해도 팩스가 1비트로 끊을 때 8x8 블록 잡음이
     글자 주변의 잔점·계단으로 드러난다. 보정을 마친 화소는 이미 '종이 순백 + 잉크'로
     정리돼 있어 PNG 로 담으면 손실이 0 이고 용량도 JPEG 보다 작다.
     색이 거의 없는 문서(도장·형광펜이 없을 때)는 **회색조 1채널**로 담아 전송·디코딩을 가볍게. */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function pngChunk(type, data) {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  }

  // 캔버스 화소 → PNG Blob (압축은 브라우저 CompressionStream, 없으면 null 을 돌려준다)
  async function docPngBlob(cv, imgData) {
    if (typeof CompressionStream !== 'function') return null;
    const W = cv.width, H = cv.height, src = imgData.data;
    // 색이 있는 화소 비율 — 도장·형광펜이 있으면 컬러, 없으면 회색조
    const step = Math.max(1, Math.floor((W * H) / 80000));
    let colored = 0, seen = 0;
    for (let i = 0, p = 0; i < W * H; i += step, p += step * 4) {
      const mx = Math.max(src[p], src[p + 1], src[p + 2]);
      const mn = Math.min(src[p], src[p + 1], src[p + 2]);
      if (mx - mn > 14) colored++;
      seen++;
    }
    const gray = colored <= seen * 0.01;
    const bpp = gray ? 1 : 3;
    const stride = W * bpp + 1;
    const raw = new Uint8Array(stride * H);
    for (let y = 0; y < H; y++) {
      let o = y * stride;
      raw[o++] = 0;                       // 필터 없음 — 팩스용 도안은 deflate 만으로 충분히 줄어든다
      for (let x = 0, p = y * W * 4; x < W; x++, p += 4) {
        if (gray) {
          raw[o++] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114 + 0.5) | 0;
        } else {
          raw[o++] = src[p]; raw[o++] = src[p + 1]; raw[o++] = src[p + 2];
        }
      }
    }
    const piped = new Response(raw).body.pipeThrough(new CompressionStream('deflate'));
    const idat = new Uint8Array(await new Response(piped).arrayBuffer());
    const ihdr = new Uint8Array(13);
    const dv = new DataView(ihdr.buffer);
    dv.setUint32(0, W); dv.setUint32(4, H);
    ihdr[8] = 8;                          // 8비트
    ihdr[9] = gray ? 0 : 2;               // 0=회색조, 2=RGB
    return new Blob([
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))
    ], { type: 'image/png' });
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

    setTimeout(async () => {
      try {
        const src = makeSource(rot);
        const out = warp(src, pts);
        let png = null;
        if (mode !== 'original') {
          const c = out.getContext('2d', { willReadFrequently: true });
          const id = c.getImageData(0, 0, out.width, out.height);
          enhancePixels(id.data, out.width, out.height, mode);
          c.putImageData(id, 0, 0);
          try {
            png = await docPngBlob(out, id);       // 무손실 — 팩스 1비트 변환에서 잡음이 안 생긴다
          } catch (e) { png = null; }              // 압축 실패·미지원 브라우저는 JPEG 로
        }
        const blob = png || await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.95));
        if (!blob) { finishApply(null, '사진을 저장하지 못했습니다.'); return; }
        const plain = String(att.origName || att.name || '첨부').replace(/\.[^.]+$/, '');
        const name = plain + (png ? '_보정.png' : '_보정.jpg');
        const file = new File([blob], name, { type: png ? 'image/png' : 'image/jpeg', lastModified: Date.now() });
        if (!att.origFile) att.origFile = att.file;
        att.file = file;
        att.name = name;
        att.size = file.size;
        att.edited = true;
        att.crop = { mode: mode, rot: rot };
        if (att.thumbUrl) { URL.revokeObjectURL(att.thumbUrl); att.thumbUrl = ''; }
        finishApply(att, null);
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

  /* ---------------- 문서 보정(종이 순백 · 1비트 팩스 대응) --------------
     v1.10.4 — 모바일팩스로 그대로 보내도 깨지지 않는 보정.
     v1.12.1 — 글자 획을 굵히지 않게 잉크 곡선을 다시 짠 버전.
     모바일팩스는 PDF 페이지를 1비트 흑백(디더링)으로 바꾸므로,
     보정 결과에 연한 회색 바탕이나 그림자가 조금이라도 남으면 검은 점으로 뭉개진다.
     그래서 '선명한 문서'와 '흑백 스캔' 모두 종이를 완전 순백(255)으로 클리핑한다.

      1) 종이 밝기 지도를 두 번 반복해 추정한다(조명·그림자 제거).
           블록 휘도 평균 → 가까운 최대값(±3칸: 가는 글자·표 선을 걸러낸다)
           + 먼 평균(±10칸: 도장·검은 덩어리를 주변 종이로 메운다) → 쌍선형 업샘플.
         휘도를 이 종이 밝기로 나눈 '비율'(종이=1.0)을 두 번 반복하면
         종이 바탕이 화면 어디서나 0.99 안팎으로 평평해진다.
      2) 비율 0.945 이상은 곧바로 순백(255) — 종이 질감·미세 잡음이 남지 않는다.
      3) 0.945 → 0.62 구간을 **선형**에 가깝게 펴서(γ=1) 글자·표 선·도장·QR을 남긴다.
         v1.10.4는 같은 구간을 0.82에서 끊고 γ=0.5로 어둡게 끌어내려,
         글자 테두리의 안티앨리어싱 화소까지 잉크가 되어 획이 1~2px씩 굵어졌다.
         이제 경계를 0.62까지 내려 잉크 곡선이 '진짜 획의 자리'에만 걸린다.
      4) 잉크 지도의 **50% 지점은 그대로 두고 경계만 세운다**(SHARP_KNEE).
         팩스가 회색을 다시 1비트로 끊을 때 획 두께가 바뀌지 않는다.
      5) 원래 색을 살려 밝기만 잉크 곡선에 맞추므로 빨간 도장은 붉게 남는다.
      6) 흑백 스캔은 같은 비율 위에서 0.78 미만을 검정으로 끊고, 1픽셀짜리 점은 지운다.
     전역 히스토그램 스트레치와 달리 화소마다 자기 주변 종이를 기준으로 삼으므로
     그림자 진 쪽이 시커멓게 뭉개지지 않고, 배경은 순백으로 날아간다.
  */
  const PAPER_PASS = 2;      // 종이 밝기 지도 반복 횟수
  const SHARP_HI = 0.945;    // 국소 종이의 94.5% 이상 → 순백(255)
  const SHARP_LO = 0.62;     // 62% 이하 → 완전 잉크 (v1.12.1: 82%→62%. 곡선을 넓게 펴서 획이 굵어지지 않게)
  const SHARP_GAM = 1.0;     // 잉크 곡선(1보다 작으면 진하게·굵게, 크면 얇게)
  const SHARP_KNEE = 1.45;   // 50% 지점은 그대로 두고 경계만 세우는 S자 강조(모바일팩스 1비트 변환 대비)
  const SPECK_LIGHT = 0.30;  // 이보다 옅은 잉크가
  const SPECK_CORE = 0.62;   // 주변에 진한 잉크 없이 홀로 있으면 먼지로 보고 지운다
  const BW_CUT = 0.78;       // 흑백 스캔: 국소 종이의 78% 미만 → 검정 (v1.12.1: 88%→78%)
  const NEAR_R = 3;          // 가까운 배경 반경(격자 칸) ≈ 화면 24~96px
  const FAR_R = 10;          // 먼 배경 반경(격자 칸) ≈ 화면 80~320px
  const FAR_FLOOR = 0.85;    // 먼 배경은 이 비율까지만 신뢰(그림자 그라데이션 보호)

  function enhancePixels(d, W, H, mode, mask) {
    const n = W * H;
    if (!n || W < 2 || H < 2) return;

    // 0) 휘도 (0~255, 잉크를 다시 칠할 때의 원래 밝기)
    const lum = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      lum[i] = (d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114 + 0.5) | 0;
    }

    // 1) 조명·그림자 제거 — 국소 종이 대비 비율(종이=1)을 두 번 반복
    let ratio = ratioMap(lum, W, H);
    for (let k = 1; k < PAPER_PASS; k++) ratio = ratioMap(ratio, W, H);

    // 2) 종이색(화이트밸런스) — 종이로 판정된 화소의 평균색을 중성 흰색에 맞춘다
    let wr = 1, wg = 1, wb = 1, pR = 0, pG = 0, pB = 0, pN = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      if (ratio[i] >= 0.94) { pR += d[p]; pG += d[p + 1]; pB += d[p + 2]; pN++; }
    }
    if (pN > 500) {
      wr = clamp(255 / Math.max(1, pR / pN), 0.85, 1.25);
      wg = clamp(255 / Math.max(1, pG / pN), 0.85, 1.25);
      wb = clamp(255 / Math.max(1, pB / pN), 0.85, 1.25);
      const wl = 0.299 * wr + 0.587 * wg + 0.114 * wb;   // 밝기는 건드리지 않고 색만
      wr /= wl; wg /= wl; wb /= wl;
    }

    // 3) 잉크 지도 t (0=종이, 255=완전 잉크) — Uint8로 두어 2600px에서도 메모리를 아긴다
    const t = new Uint8Array(n);
    const span = SHARP_HI - SHARP_LO;
    for (let i = 0; i < n; i++) {
      const r = ratio[i];
      if (mode === 'bw') { t[i] = r < BW_CUT ? 255 : 0; continue; }
      let v = (SHARP_HI - r) / span;
      if (v <= 0) { t[i] = 0; continue; }
      if (v > 1) v = 1;
      let ink = SHARP_GAM === 1 ? v : Math.pow(v, SHARP_GAM);
      if (SHARP_KNEE !== 1) {
        ink = (ink - 0.5) * SHARP_KNEE + 0.5;   // 50%는 고정, 경계만 세운다
        if (ink < 0) ink = 0; else if (ink > 1) ink = 1;
      }
      t[i] = (ink * 255 + 0.5) | 0;
    }
    if (mode === 'bw') despeckleDots(t, W, H);
    else despeckle(t, W, H);

    // 4) 잉크를 다시 칠한다 — 종이는 순백, 잉크는 원래 색을 유지한 채 진하게
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      if (mask && !mask[i]) continue;
      const ti = t[i];
      if (mode === 'bw' || ti === 0) {
        // 흑백 스캔은 완전한 0/255, 문서 모드는 종이를 순백으로
        const v = mode === 'bw' ? (ti > 0 ? 0 : 255) : 255;
        d[p] = d[p + 1] = d[p + 2] = v;
        d[p + 3] = 255;
        continue;
      }
      const L = lum[i] > 1 ? lum[i] : 1;
      const k = (255 * (1 - ti / 255)) / L;
      d[p] = d[p] * wr * k;
      d[p + 1] = d[p + 1] * wg * k;
      d[p + 2] = d[p + 2] * wb * k;
      d[p + 3] = 255;
    }
  }

  // 격자 최댓값(±r칸) — 가는 글자·표 선을 종이 밝기에서 걸러낸다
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

  // 격자 3x3 평균 — 최댓값 지도의 계단을 부드럽게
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

  // 국소 종이 밝기로 나눈 비율 지도(종이≈1.0). src는 '밝을수록 종이'인 배열이면 된다.
  function ratioMap(src, W, H) {
    const step = clamp(Math.round(Math.min(W, H) / 120), 4, 16);
    const gw = Math.max(2, Math.ceil(W / step)), gh = Math.max(2, Math.ceil(H / step));
    const cn = gw * gh;
    const mean = new Float32Array(cn), cnt = new Float32Array(cn);
    for (let y = 0; y < H; y++) {
      const row = y * W, by = Math.min(gh - 1, (y / step) | 0);
      for (let x = 0; x < W; x++) {
        const bi = by * gw + Math.min(gw - 1, (x / step) | 0);
        mean[bi] += src[row + x];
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
    // 종이 기준값(상위 10% 지점) — 아주 어두운 영역의 증폭을 막는 하한으로만 쓴다
    const P = percentile(src, 0.9);
    const floor = Math.max(P * 0.05, 0.02);

    const out = new Float32Array(W * H);
    const gx0 = new Int32Array(W), gx1 = new Int32Array(W), gxf = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let g = x / step - 0.5;
      if (g < 0) g = 0; else if (g > gw - 1) g = gw - 1;
      const i0 = Math.floor(g);
      gx0[x] = i0;
      gx1[x] = Math.min(i0 + 1, gw - 1);
      gxf[x] = g - i0;
    }
    for (let y = 0; y < H; y++) {
      let gy = y / step - 0.5;
      if (gy < 0) gy = 0; else if (gy > gh - 1) gy = gh - 1;
      const j0 = Math.floor(gy), jf = gy - j0, j1 = Math.min(j0 + 1, gh - 1);
      const r0 = j0 * gw, r1 = j1 * gw;
      const w00 = 1 - jf, w01 = jf;
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const a0 = gx0[x], a1 = gx1[x], f = gxf[x], g0 = 1 - f;
        let B = near[r0 + a0] * g0 * w00 + near[r0 + a1] * f * w00 +
                near[r1 + a0] * g0 * w01 + near[r1 + a1] * f * w01;
        if (B < floor) B = floor;
        const i = row + x;
        const v = src[i] / B;
        out[i] = v > 1.6 ? 1.6 : v;      // 과도한 증폭 방지
      }
    }
    return out;
  }

  // 옅은 잉크가 주변에 진한 잉크 없이 홀로 떨어진 점이면 지운다(먼지·JPEG 잡음)
  function despeckle(t, W, H) {
    const src = t.slice();
    const light = SPECK_LIGHT * 255, core = SPECK_CORE * 255;
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const i = row + x, v = src[i];
        if (v <= 0 || v >= light) continue;
        let mx = 0;
        for (let dy = -1; dy <= 1 && mx < core; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          const rr = yy * W;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            const w = src[rr + xx];
            if (w > mx) mx = w;
          }
        }
        if (mx < core) t[i] = 0;
      }
    }
  }

  // 1비트 스캔에서 홀로 찍힌 점(3x3에 자기 포함 2개 이하)을 지운다
  function despeckleDots(t, W, H) {
    const src = t.slice();
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const i = row + x;
        if (src[i] <= 0) continue;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          const rr = yy * W;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            if (src[rr + xx] > 0) c++;
          }
        }
        if (c <= 2) t[i] = 0;
      }
    }
  }

  // 배열의 백분위(히스토그램 512칸)
  function percentile(arr, q) {
    let max = 0;
    for (let i = 0; i < arr.length; i++) if (arr[i] > max) max = arr[i];
    if (max <= 0) return 0;
    const bins = 512, hist = new Uint32Array(bins), k = (bins - 1) / max;
    for (let i = 0; i < arr.length; i++) hist[Math.min(bins - 1, (arr[i] * k) | 0)]++;
    const goal = arr.length * q;
    let acc = 0;
    for (let b = 0; b < bins; b++) {
      acc += hist[b];
      if (acc >= goal) return b / k;
    }
    return max;
  }

  window.ClaimCrop = {
    edit: edit,
    isOpen: () => S.active,
    modeLabel: (m) => MODE_LABEL[m] || '',
    // 검증용: 임의의 ImageData에서 문서 경계 감지만 따로 돌린다
    detect: (imgData, w, h) => detectQuad(imgData, w, h),
    // 검증용: 임의의 ImageData에 문서 보정(그림자 제거·이진화)만 따로 돌린다
    enhance: (imgData, w, h, mode) => enhancePixels(imgData.data, w, h, mode),
    // 검증용: 원본 캔버스를 네 꼭짓점으로 원근 보정만 따로 돌린다
    warp: (srcCanvas, pts) => warp(srcCanvas, pts)
  };
})();
