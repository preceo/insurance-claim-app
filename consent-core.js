/* ============================================================
   KB 가설동 동의서 자동 작성 — 핵심 로직 (v1.1.0)
   - 화면(consent.html)과 분리된 순수 로직: pdf-lib 만 의존
   - 좌표는 모두 '위에서부터' 잰 pt 단위 (PDF 좌표로 변환해 그림)
   - Node 테스트와 브라우저가 같은 코드를 쓴다
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ConsentCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.1.0';

  /* ---------- 실측 좌표 (20261205_정진규_가설동.pdf, 595x842pt) ----------
     체크박스: KB 양식의 주황 테두리 네모의 바깥 테두리 실측값.
     날짜: 인쇄된 '20  년   월   일' 글자의 좌우 끝을 실측해 그 사이에 숫자를 넣는다.
     서명: 3쪽 동의자/법정대리인 표의 칸 안쪽. */
  var FORM = {
    id: 'kb-consent',
    title: 'KB손해보험 [필수] 고객정보 관리 및 가입설계를 위한 상세 동의서',
    pageSize: { width: 595, height: 842 },
    boxes: [
      { id: 'p1_uid', page: 0, sec: '1. 수집·이용에 관한 사항', label: '고유식별정보', x: 499.0, y: 292.9, w: 32.7, h: 31.3 },
      { id: 'p1_sens', page: 0, sec: '1. 수집·이용에 관한 사항', label: '민감정보', x: 499.0, y: 351.9, w: 32.7, h: 31.3 },
      { id: 'p1_cred', page: 0, sec: '1. 수집·이용에 관한 사항', label: '개인(신용)정보', x: 499.0, y: 470.7, w: 32.7, h: 31.3 },
      { id: 'p2_uid', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '고유식별정보 제공', x: 498.2, y: 186.7, w: 33.5, h: 31.5 },
      { id: 'p2_sens', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '민감정보 제공', x: 498.2, y: 247.5, w: 33.5, h: 31.3 },
      { id: 'p2_cred', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '개인(신용)정보 제공', x: 495.4, y: 358.7, w: 32.7, h: 31.4 },
      { id: 'p2_abroad', page: 1, sec: '2.2 제공에 관한 사항(국외)', label: '국외 제공(개인(신용)정보)', x: 479.9, y: 701.5, w: 32.7, h: 31.3 },
      { id: 'p3_sens', page: 2, sec: '3. 조회에 관한 사항', label: '민감정보 조회', x: 496.8, y: 345.8, w: 32.8, h: 31.3 },
      { id: 'p3_cred', page: 2, sec: '3. 조회에 관한 사항', label: '개인(신용)정보 조회', x: 496.8, y: 446.9, w: 32.8, h: 32.4 }
    ],
    date: {
      page: 2,
      baseline: 509.7,          // 인쇄된 '20 년 월 일' 글자의 밑선(y, 위에서부터)
      size: 12.4,
      slots: {
        year: { x0: 231.5, x1: 264.2 },
        month: { x0: 271.1, x1: 316.4 },
        day: { x0: 323.6, x1: 374.8 }
      }
    },
    /* 서명칸 (3쪽 표: 세로줄 90.4·174.8·278.9·406.9·524.2, 칸 높이 579.2~659.1)
       - 동의자: 표 전체 높이를 손글씨 자유 공간으로 쓰고, '이름으로 대신' 글씨는
         왼쪽 인쇄된 성명(114~153, 밑선 626.1)과 같은 크기·높이로 앉힌다.
       - 법정대리인(친권자) 한 명:
           · 이름  = 칸 왼쪽(nameBox 280.5~349.5, 밑선 616)
           · 서명  = 칸 오른쪽 (인) 글자(385.7~399.5, 601.8~610.3) 위·옆 자리.
                     손글씨는 (인) 자리를 덮으며 찍히고, 이름 서명 글씨는 (인) 바로 위에 앉힌다.
           · 점선(629.5)과 그 아래 '※ 본인은 …' 안내글(636~653)은 건드리지 않는다. */
    sign: {
      signer: {
        page: 2, x: 176.3, y: 581.5, w: 101.6, h: 76.0, label: '동의자 서명(인)',
        textSize: 13, textBaseline: 624.1
      },
      guardian1: {
        page: 2, x: 351.5, y: 581.0, w: 55.0, h: 45.0, label: '법정대리인(친권자) 서명',
        textSize: 12.5, textBaseline: 597.5, textX: 388.0,
        nameBox: { x: 280.5, y: 581.0, w: 69.0, h: 45.0, size: 14, baseline: 616.0, label: '법정대리인(친권자) 이름' }
      }
    }
  };

  /* ---------- 유틸 ---------- */
  function dataUrlToBytes(dataUrl) {
    var s = String(dataUrl || '');
    var i = s.indexOf(',');
    if (i < 0) return null;
    var head = s.slice(0, i);
    var body = s.slice(i + 1);
    if (head.indexOf('base64') < 0) {
      // data:image/png;utf8,... 같은 희귀 형식은 무시
      return null;
    }
    var bin = (typeof atob === 'function')
      ? atob(body)
      : Buffer.from(body, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return out;
  }

  function todayParts(now) {
    var d = now || new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return { year: String(d.getFullYear()).slice(2), month: p(d.getMonth() + 1), day: p(d.getDate()), full: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) };
  }

  /* ---------- PDF 그리기 ---------- */
  function tickSegments(box) {
    // 네모 안쪽에 V 자 체크 (위에서부터 좌표)
    var x0 = box.x, y0 = box.y, w = box.w, h = box.h;
    return [
      [x0 + 0.19 * w, y0 + 0.53 * h, x0 + 0.42 * w, y0 + 0.83 * h],
      [x0 + 0.42 * w, y0 + 0.83 * h, x0 + 0.82 * w, y0 + 0.22 * h]
    ];
  }

  /**
   * 동의서 PDF 생성
   * @param {object} o
   *   o.PDFLib        window.PDFLib
   *   o.srcBytes      원본 PDF (Uint8Array/ArrayBuffer)
   *   o.fontBytes     (선택) 한글 폰트 TTF — '이름으로 대신' 서명에 사용
   *   o.boxes         { [id]: true|false }  (없으면 전부 체크)
   *   o.date          { year, month, day } | null (null이면 날짜 미기입)
   *   o.marks         { signer: {dataUrl}|{text}, guardian1: ..., guardian2: ... }
   *   o.ink           [r,g,b] 0~1 (기본 검정)
   * @returns {Promise<Uint8Array>}
   */
  async function buildPdf(o) {
    var PDFLib = o.PDFLib;
    if (!PDFLib) throw new Error('pdf-lib을 불러오지 못했습니다.');
    var PDFDocument = PDFLib.PDFDocument, rgb = PDFLib.rgb, StandardFonts = PDFLib.StandardFonts;
    var LineCapStyle = PDFLib.LineCapStyle;

    var src = o.srcBytes instanceof Uint8Array ? o.srcBytes : new Uint8Array(o.srcBytes);
    var doc = await PDFDocument.load(src, { ignoreEncryption: true, updateMetadata: false });
    var pages = doc.getPages();
    if (pages.length < 3) throw new Error('3쪽짜리 KB 가설동 동의서가 아닙니다. (' + pages.length + '쪽)');

    var ink = o.ink ? rgb(o.ink[0], o.ink[1], o.ink[2]) : rgb(0.06, 0.06, 0.10);

    /* 1) 체크 9곳 */
    var boxes = o.boxes || {};
    FORM.boxes.forEach(function (b) {
      var on = boxes[b.id] === undefined ? true : !!boxes[b.id];
      if (!on) return;
      var page = pages[b.page];
      var H = page.getHeight();
      var segs = tickSegments(b);
      segs.forEach(function (s) {
        page.drawLine({
          start: { x: s[0], y: H - s[1] },
          end: { x: s[2], y: H - s[3] },
          thickness: 2.2,
          color: ink,
          lineCap: LineCapStyle ? LineCapStyle.Round : undefined
        });
      });
    });

    /* 2) 날짜 20__년 __월 __일 */
    if (o.date && o.date.year && o.date.month && o.date.day) {
      var dp = pages[FORM.date.page];
      var DH = dp.getHeight();
      var font = await doc.embedFont(StandardFonts.Helvetica);
      var slots = FORM.date.slots;
      [['year', o.date.year], ['month', o.date.month], ['day', o.date.day]].forEach(function (pair) {
        var text = String(pair[1]).trim();
        if (!text) return;
        var slot = slots[pair[0]];
        var size = FORM.date.size;
        var w = font.widthOfTextAtSize(text, size);
        var x = slot.x0 + ((slot.x1 - slot.x0) - w) / 2;
        if (x < slot.x0) x = slot.x0;
        dp.drawText(text, {
          x: x, y: DH - FORM.date.baseline,
          size: size, font: font, color: ink
        });
      });
    }

    /* 3) 서명칸 */
    var marks = o.marks || {};
    var keyFont = null;
    if (o.fontBytes && (marks.signer || marks.guardian1)) {
      var hasText = ['signer', 'guardian1'].some(function (k) {
        return marks[k] && ((!marks[k].dataUrl && marks[k].text) || marks[k].nameText);
      });
      if (hasText) {
        if (!(PDFLib && PDFLib.PDFDocument) || typeof doc.registerFontkit !== 'function') {
          throw new Error('한글 폰트를 넣을 수 없습니다.');
        }
        if (o.fontkit) doc.registerFontkit(o.fontkit);
        keyFont = await doc.embedFont(o.fontBytes, { subset: false });
      }
    }

    var keys = ['signer', 'guardian1'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var m = marks[k];
      if (!m) continue;
      var cell = FORM.sign[k];
      var page2 = pages[cell.page];
      var H2 = page2.getHeight();

      /* 같은 칸 왼쪽에 법정대리인 이름을 함께 적는다 */
      if (m.nameText && cell.nameBox) {
        var nb = cell.nameBox;
        if (!keyFont) {
          if (!(o.fontBytes) || typeof doc.registerFontkit !== 'function') throw new Error('한글 폰트를 넣을 수 없습니다.');
          if (o.fontkit) doc.registerFontkit(o.fontkit);
          keyFont = await doc.embedFont(o.fontBytes, { subset: false });
        }
        var ntxt = String(m.nameText).trim();
        var nfs = nb.size || 14;
        var nw = keyFont.widthOfTextAtSize(ntxt, nfs);
        while (nw > nb.w && nfs > 8) { nfs -= 0.25; nw = keyFont.widthOfTextAtSize(ntxt, nfs); }
        var nbase = (nb.baseline != null) ? nb.baseline : nb.y + nb.h / 2 + nfs * 0.35;
        page2.drawText(ntxt, {
          x: nb.x + (nb.w - nw) / 2,
          y: H2 - nbase,
          size: nfs, font: keyFont, color: ink
        });
      }
      if (m.dataUrl) {
        var png = await doc.embedPng(dataUrlToBytes(m.dataUrl));
        var scale = Math.min(cell.w / png.width, cell.h / png.height);
        var w2 = png.width * scale, h2 = png.height * scale;
        page2.drawImage(png, {
          x: cell.x + (cell.w - w2) / 2,
          y: H2 - (cell.y + cell.h) + (cell.h - h2) / 2,
          width: w2, height: h2
        });
      } else if (m.text) {
        if (!keyFont) {
          keyFont = await doc.embedFont(StandardFonts.Helvetica);
        }
        var txt = String(m.text).trim();
        var fs = cell.textSize || Math.min(cell.h * 0.34, 26);
        var tw = keyFont.widthOfTextAtSize(txt, fs);
        while (tw > cell.w * 0.92 && fs > 6) { fs -= 0.25; tw = keyFont.widthOfTextAtSize(txt, fs); }
        var baseline = (cell.textBaseline != null)
          ? cell.textBaseline
          : cell.y + cell.h / 2 + fs * 0.35;
        page2.drawText(txt, {
          x: (cell.textX != null) ? cell.textX - tw / 2 : cell.x + (cell.w - tw) / 2,
          y: H2 - baseline,
          size: fs, font: keyFont, color: ink
        });
      }
    }

    if (typeof doc.setProducer === 'function') doc.setProducer('클레임메이트 · 가설동 동의서 (v' + VERSION + ')');
    if (typeof doc.setCreationDate === 'function') doc.setCreationDate(new Date());
    if (typeof doc.setModificationDate === 'function') doc.setModificationDate(new Date());

    return await doc.save({ useObjectStreams: false });
  }

  /* ---------- PDF 안의 글자(고객명·팩스번호) 읽기 ----------
     OZ 리포트가 만든 PDF는 Identity-H(2바이트) CID 글꼴에 ToUnicode 맵이 붙어 있다.
     ToUnicode 맵을 모아 두 글자씩 풀어내고, 고객명/FAX수신번호를 정규식으로 뽑는다. */
  function bytesToLatin1(u8) {
    var out = '';
    var CH = 8192;
    for (var i = 0; i < u8.length; i += CH) {
      out += String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + CH, u8.length)));
    }
    return out;
  }

  async function inflateBytes(bytes, mode) {
    if (typeof DecompressionStream === 'undefined') return null;
    // 스트림 끝에 붙은 개행(\r\n)은 압축 데이터가 아니다. 그대로 넣으면 Chrome 의
    // DecompressionStream 이 "Failed to fetch" 로 실패한다(Node 는 넘어간다).
    var end = bytes.length;
    while (end > 0 && (bytes[end - 1] === 0x0a || bytes[end - 1] === 0x0d || bytes[end - 1] === 0x20)) end--;
    var view = bytes.subarray(0, end);
    try {
      var ds = new DecompressionStream(mode);
      var res = new Response(new Blob([view]).stream().pipeThrough(ds));
      var ab = await res.arrayBuffer();
      return new Uint8Array(ab);
    } catch (e) { return null; }
  }

  function parseCmap(text, map) {
    var re = /beginbfchar([\s\S]*?)endbfchar/g, m;
    while ((m = re.exec(text))) {
      var body = m[1];
      var pair = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, p;
      while ((p = pair.exec(body))) {
        var code = parseInt(p[1], 16);
        var uni = p[2];
        var s = '';
        for (var i = 0; i + 3 < uni.length + 1; i += 4) s += String.fromCharCode(parseInt(uni.substr(i, 4), 16));
        map[code] = s;
      }
    }
    var rer = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = rer.exec(text))) {
      var body2 = m[1];
      var tri = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, t;
      while ((t = tri.exec(body2))) {
        var lo = parseInt(t[1], 16), hi = parseInt(t[2], 16), base = parseInt(t[3], 16);
        for (var c = lo; c <= hi && c - lo < 512; c++) map[c] = String.fromCharCode(base + (c - lo));
      }
    }
  }

  function unescapePdfString(s) {
    return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, function (all, g) {
      if (g === 'n') return '\n';
      if (g === 'r') return '\r';
      if (g === 't') return '\t';
      if (g === 'b') return '\b';
      if (g === 'f') return '\f';
      if (g === '(' || g === ')' || g === '\\') return g;
      return String.fromCharCode(parseInt(g, 8));
    });
  }

  function decodeTj(text, map, twoByte) {
    var out = '';
    if (twoByte) {
      for (var i = 0; i + 1 < text.length; i += 2) {
        var code = (text.charCodeAt(i) << 8) | text.charCodeAt(i + 1);
        out += map[code] !== undefined ? map[code] : '';
      }
    } else {
      for (var j = 0; j < text.length; j++) {
        out += map[text.charCodeAt(j)] !== undefined ? map[text.charCodeAt(j)] : '';
      }
    }
    return out;
  }

  async function extractInfo(srcBytes) {
    var u8 = srcBytes instanceof Uint8Array ? srcBytes : new Uint8Array(srcBytes);
    var latin = bytesToLatin1(u8);
    var map = {};
    var contentText = '';
    var re = /(\d+)\s+\d+\s+obj\b/g, m;
    var dicts = [];
    while ((m = re.exec(latin))) {
      var start = re.lastIndex;
      var end = latin.indexOf('endobj', start);
      if (end < 0) break;
      var body = latin.slice(start, end);
      if (body.indexOf('stream') < 0) continue;
      var sIdx = body.indexOf('stream');
      var dataStart = start + sIdx + 6;
      if (latin[dataStart] === '\r') dataStart++;
      if (latin[dataStart] === '\n') dataStart++;
      var eIdx = latin.indexOf('endstream', dataStart);
      if (eIdx < 0) continue;
      var raw = u8.subarray(dataStart, eIdx);
      var rawEnd = raw.length;
      while (rawEnd > 0 && (raw[rawEnd - 1] === 0x0a || raw[rawEnd - 1] === 0x0d)) rawEnd--;
      raw = raw.subarray(0, rawEnd);
      var txt = '';
      var asText = bytesToLatin1(raw.subarray(0, Math.min(raw.length, 4000)));
      if (/beginbfchar|beginbfrange|BT\b|Tj\b/.test(asText)) {
        txt = bytesToLatin1(raw);
      } else {
        var inf = await inflateBytes(raw, 'deflate');
        if (!inf) inf = await inflateBytes(raw, 'deflate-raw');
        if (inf) txt = bytesToLatin1(inf);
      }
      if (!txt) continue;
      if (txt.indexOf('beginbfchar') >= 0 || txt.indexOf('beginbfrange') >= 0) parseCmap(txt, map);
      if (txt.indexOf('BT') >= 0 && txt.indexOf('Tj') >= 0) dicts.push(txt);
    }
    var twoByte = Object.keys(map).some(function (k) { return Number(k) > 255; });
    for (var d = 0; d < dicts.length; d++) {
      var blocks = dicts[d].split(/BT\b/);
      for (var b = 1; b < blocks.length; b++) {
        var one = blocks[b].split(/ET\b/)[0];
        var line = '';
        var tj = /\(((?:\\.|[^\\()])*)\)\s*Tj/g, g;
        while ((g = tj.exec(one))) line += decodeTj(unescapePdfString(g[1]), map, twoByte);
        if (!line.trim()) {
          var arr = /\[([\s\S]*?)\]\s*TJ/g, ag;
          while ((ag = arr.exec(one))) {
            var inner = /\(((?:\\.|[^\\()])*)\)/g, ig;
            while ((ig = inner.exec(ag[1]))) line += decodeTj(unescapePdfString(ig[1]), map, twoByte);
          }
        }
        if (line.trim()) contentText += line.replace(/\s+/g, ' ').trim() + '\n';
      }
    }
    var name = '', fax = '';
    var nm = contentText.match(/고객명\s*[::]\s*([가-힣A-Za-z]{2,10})/);
    if (nm) name = nm[1];
    var fx = contentText.match(/FAX\s*수신\s*번호\s*[::]\s*([0-9][0-9\-\s]{7,18})/);
    if (fx) fax = fx[1].replace(/\s+/g, '');
    if (!fax) {
      var fx2 = contentText.match(/(0\d{1,3}-\d{3,4}-\d{4})/);
      if (fx2) fax = fx2[1];
    }
    return { name: name, fax: fax, text: contentText };
  }

  return {
    VERSION: VERSION,
    FORM: FORM,
    buildPdf: buildPdf,
    extractInfo: extractInfo,
    todayParts: todayParts,
    tickSegments: tickSegments
  };
});
