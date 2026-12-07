/* ============================================================
   가설동 동의서 자동 작성 — 핵심 로직 (v2.2.2)
   · KB손보 · 메리츠 · 삼성화재 · DB손보 4개사 양식을 한 코드로 처리한다
   · 화면(consent.html)과 분리된 순수 로직: pdf-lib 만 의존
   · 좌표는 모두 '위에서부터' 잰 pt 단위 (PDF 좌표로 변환해 그림)
   · Node 테스트와 브라우저가 같은 코드를 쓴다
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ConsentCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '2.2.2';

  /* ============================================================
     1) KB손보 — 20261206_이매움_가설동.pdf (595x842pt, 3쪽)
     체크박스: 주황 테두리 네모 안쪽. 날짜/서명: 3쪽 표 실측.
     ============================================================ */
  var FORM_KB = {
    id: 'kb-consent',
    insurer: 'kb',
    label: 'KB손보',
    company: 'KB손해보험',
    title: 'KB손해보험 [필수] 고객정보 관리 및 가입설계를 위한 상세 동의서',
    pages: 3,
    fax: '0505-136-4945',
    nameFill: true,        // 성명란이 빈 옛 양식이면 고객명을 성명칸에 찍는다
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
       - 성명란이 비어 있는 옛 양식을 위해 동의자 성명칸(90.4~174.8)도 nameBox 로 둔다. */
    sign: {
      signer: {
        page: 2, x: 176.3, y: 581.5, w: 101.6, h: 76.0, label: '동의자 서명(인)',
        textSize: 13, textBaseline: 624.1, textX: 226.9,
        nameBox: { x: 91.0, y: 581.5, w: 83.0, h: 76.0, size: 14, baseline: 626.1, label: '동의자 성명' }
      },
      guardian1: {
        page: 2, x: 348.0, y: 583.0, w: 62.0, h: 42.0, label: '법정대리인(친권자) 서명',
        textSize: 12.5, textBaseline: 615.0, textX: 374.0,
        nameBox: { x: 280.5, y: 581.0, w: 69.0, h: 45.0, size: 12.5, baseline: 615.0, label: '법정대리인(친권자) 이름' }
      }
    }
  };

  /* ============================================================
     2) 메리츠화재 — 20261206_정진규_가설동.pdf (595x842pt, 3쪽)
     동의칸: 오른쪽 '동의함' 흰 네모(40x15pt). 왼쪽은 '동의하지않음'.
     동의함 네모는 가로로 길어 체크는 안쪽 정사각형에 맞춰 찍는다.
     서명표(3쪽): 20~113 구분 / 113~205 성명 / 205~297 서명날인 /
                  297~390 구분 / 390~482 성명 / 482~575 서명날인
     행: 머리글 460~480, 동의자 480~500, 동의일자 500~520
     ============================================================ */
  var FORM_MERITZ = {
    id: 'meritz-consent',
    insurer: 'meritz',
    label: '메리츠',
    company: '메리츠화재',
    title: '메리츠화재 [필수] 고객정보관리 및 가입설계를 위한 개인(신용)정보 처리 상세 동의서',
    pages: 3,
    fax: '0505-048-1000',
    pageSize: { width: 595, height: 842 },
    boxes: [
      { id: 'p1_uid', page: 0, sec: '1. 수집·이용에 관한 사항', label: '고유식별정보 수집·이용', x: 530.0, y: 310.0, w: 40.0, h: 15.0 },
      { id: 'p1_sens', page: 0, sec: '1. 수집·이용에 관한 사항', label: '민감정보 수집·이용', x: 530.0, y: 369.0, w: 40.0, h: 15.0 },
      { id: 'p1_cred', page: 0, sec: '1. 수집·이용에 관한 사항', label: '개인(신용)정보 수집·이용', x: 530.0, y: 482.0, w: 40.0, h: 15.0 },
      { id: 'p2_uid', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '고유식별정보 제공', x: 530.0, y: 108.0, w: 40.0, h: 15.0 },
      { id: 'p2_sens', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '민감정보 제공', x: 530.0, y: 162.0, w: 40.0, h: 15.0 },
      { id: 'p2_cred', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '개인(신용)정보 제공', x: 530.0, y: 240.0, w: 40.0, h: 15.0 },
      { id: 'p2_abroad', page: 1, sec: '2.2 제공에 관한 사항(국외)', label: '국외 제공(개인(신용)정보)', x: 530.0, y: 707.0, w: 40.0, h: 15.0 },
      { id: 'p3_uid', page: 2, sec: '3. 조회에 관한 사항', label: '고유식별정보 조회', x: 530.0, y: 287.0, w: 40.0, h: 15.0 },
      { id: 'p3_sens', page: 2, sec: '3. 조회에 관한 사항', label: '민감정보 조회', x: 530.0, y: 339.0, w: 40.0, h: 15.0 },
      { id: 'p3_cred', page: 2, sec: '3. 조회에 관한 사항', label: '개인(신용)정보 조회', x: 530.0, y: 440.0, w: 40.0, h: 15.0 }
    ],
    date: {
      page: 2,
      baseline: 514.2,          // 인쇄된 '20   년   월   일' 밑선
      size: 11,
      slots: {
        year: { x0: 153.1, x1: 181.2 },
        month: { x0: 190.6, x1: 218.6 },
        day: { x0: 228.0, x1: 258.8 }
      }
    },
    /* 서명칸 — 인쇄된 '(서명)' 글자(205~231)를 피해 그 오른쪽 빈 자리를 쓴다.
       동의자 서명 자리: x 232~295, y 480~499 (약 63x19pt)
       법정대리인1: 이름 391~481 · 서명 483~574 (480~500 행)
       법정대리인2: 같은 열, 500~520 행 (지금 화면은 1명만 쓴다) */
    sign: {
      signer: {
        page: 2, x: 232.0, y: 480.5, w: 63.0, h: 19.0, label: '동의자 서명',
        textSize: 11, textBaseline: 496.0, textX: 263.5,
        nameBox: { x: 114.0, y: 480.5, w: 90.0, h: 19.0, size: 12, baseline: 494.2, label: '동의자 성명' }
      },
      guardian1: {
        page: 2, x: 483.0, y: 480.5, w: 91.0, h: 19.0, label: '법정대리인1 서명',
        textSize: 11, textBaseline: 496.0, textX: 528.5,
        nameBox: { x: 391.0, y: 480.5, w: 90.0, h: 19.0, size: 12, baseline: 494.2, label: '법정대리인1 성명' }
      }
    }
  };

  /* ============================================================
     3) 삼성화재 — 20261206_박정호_삼성화재_가설동.pdf (595x842pt, 3쪽)
     동의칸: 파란 테두리 네모. 왼쪽(380.5~403.1)=동의하지 않음,
             오른쪽(502.9~525.6)=동의함. 한 변 22.7pt.
     서명표(3쪽): 128.3~165.8 동의자 / 165.8~257.4 동의자 서명(인) /
                  257.4~317.3 구분 / 317.3~408.9 법정대리인 서명(인) /
                  408.9~531.4 날짜. 표 높이 747.7~790.0,
                  법정대리인 칸만 768.6 에서 두 줄(1·2)로 나뉜다.
     ============================================================ */
  var FORM_SAMSUNG = {
    id: 'samsung-consent',
    insurer: 'samsung',
    label: '삼성화재',
    company: '삼성화재해상보험',
    title: '삼성화재 [필수] 고객정보관리 및 가입설계를 위한 상세동의서',
    pages: 3,
    fax: '0505-166-1001',
    pageSize: { width: 595, height: 842 },
    boxes: [
      { id: 'p1_uid', page: 0, sec: '1. 수집·이용에 관한 사항', label: '고유식별정보 수집·이용', x: 502.9, y: 319.8, w: 22.7, h: 22.7 },
      { id: 'p1_sens', page: 0, sec: '1. 수집·이용에 관한 사항', label: '민감정보 수집·이용', x: 502.9, y: 380.5, w: 22.7, h: 22.7 },
      { id: 'p1_cred', page: 0, sec: '1. 수집·이용에 관한 사항', label: '개인(신용)정보 수집·이용', x: 502.9, y: 461.5, w: 22.7, h: 22.7 },
      { id: 'p2_uid', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '고유식별정보 제공', x: 502.9, y: 85.6, w: 22.7, h: 22.7 },
      { id: 'p2_sens', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '민감정보 제공', x: 502.9, y: 144.6, w: 22.7, h: 22.7 },
      { id: 'p2_cred', page: 1, sec: '2. 제공에 관한 사항(국내)', label: '개인(신용)정보 제공', x: 502.9, y: 212.1, w: 22.7, h: 22.7 },
      { id: 'p2_abroad', page: 1, sec: '2.2 제공에 관한 사항(국외)', label: '국외 제공(개인(신용)정보)', x: 502.9, y: 580.6, w: 22.7, h: 22.7 },
      { id: 'p3_sens', page: 2, sec: '3. 조회에 관한 사항', label: '민감정보 조회', x: 502.9, y: 228.5, w: 22.7, h: 22.7 },
      { id: 'p3_cred', page: 2, sec: '3. 조회에 관한 사항', label: '개인(신용)정보 조회', x: 502.9, y: 352.1, w: 22.7, h: 22.7 }
    ],
    date: {
      page: 2,
      baseline: 772.8,          // 인쇄된 '20   년   월   일' 밑선
      size: 10,
      slots: {
        year: { x0: 430.0, x1: 450.2 },
        month: { x0: 459.2, x1: 483.9 },
        day: { x0: 492.9, x1: 515.1 }
      }
    },
    /* 서명칸 — 왼쪽 빈 자리(167~233)에 고객 이름 자동 기입, 오른쪽 '(인)' (238~255.5) 위에 서명(손글씨 또는 이름으로 대신).
       법정대리인1: 윗줄 747.7~768.6 — 왼쪽 x 318~382 이름(nameBox), 오른쪽 '(인)' 390~407.6 위에 서명.
       법정대리인2: 아랫줄 768.6~790 (지금 화면은 1명만 쓴다) */
    sign: {
      signer: {
        page: 2, x: 226.0, y: 749.0, w: 34.0, h: 38.0, label: '동의자 서명(인)',
        textSize: 10.5, textBaseline: 771.5, textX: 246.0,
        nameBox: { x: 167.0, y: 749.0, w: 66.0, h: 38.0, size: 13, baseline: 776.0, alwaysFill: true }
      },
      guardian1: {
        page: 2, x: 382.0, y: 749.0, w: 28.0, h: 19.0, label: '법정대리인1 서명(인)',
        textSize: 9.0, textBaseline: 763.0, textX: 398.5,
        nameBox: { x: 318.0, y: 749.0, w: 64.0, h: 19.0, size: 10.5, baseline: 763.5 }
      }
    }
  };

  /* ============================================================
     4) DB손해보험 — 20261207_정진규_메리츠…가 아니라
        downloads/gaseoldong/1FUSD7-…__전승욱, 전민기.pdf (595x842pt)
     · 한 사람분 = 2쪽. 4쪽 파일은 두 사람분 합본이다(1·2쪽 첫 번째 분,
       3·4쪽 두 번째 분). 그래서 서명표도 2쪽과 4쪽에 하나씩 있다.
     · 동의함 네모: '동의함' 글자 오른쪽의 작은 네모(약 16x15pt).
       1쪽에 6곳(수집 3·국내 제공 3), 2쪽에 5곳(제공 2·조회 3).
     · 날짜는 서류 왼쪽 아래에 인쇄돼 나온다(2026-12-07) — 찍지 않는다.
     · 서명표(2·4쪽): 246.4~297.5 동의자 / 297.5~348.7 법정대리인1 /
       348.7~398.3 법정대리인2 / 522.8~571.4 '1인이 서명한 경우' 서명(인).
       성명 줄 669.0~686.2, 서명 줄 686.2~728.3.
     ============================================================ */
  function dbChecks(off, pre) {
    return [
      { id: pre + 'c1', page: off + 0, sec: '1. 수집·이용에 관한 사항', label: '고유식별정보 수집·이용', x: 550.6, y: 253.6, w: 16.4, h: 14.6 },
      { id: pre + 'c2', page: off + 0, sec: '1. 수집·이용에 관한 사항', label: '민감정보 수집·이용', x: 550.1, y: 290.4, w: 16.5, h: 14.6 },
      { id: pre + 'c3', page: off + 0, sec: '1. 수집·이용에 관한 사항', label: '개인(신용)정보 수집·이용', x: 548.2, y: 399.2, w: 16.4, h: 14.7 },
      { id: pre + 'c4', page: off + 0, sec: '2-1. 국내 제공에 관한 사항', label: '고유식별정보 제공', x: 550.4, y: 583.4, w: 16.5, h: 14.7 },
      { id: pre + 'c5', page: off + 0, sec: '2-1. 국내 제공에 관한 사항', label: '민감정보 제공', x: 551.8, y: 620.2, w: 16.5, h: 14.6 },
      { id: pre + 'c6', page: off + 0, sec: '2-1. 국내 제공에 관한 사항', label: '개인(신용)정보 제공', x: 551.8, y: 709.0, w: 16.5, h: 14.6 },
      { id: pre + 'c7', page: off + 1, sec: '2-1. 국내 제공에 관한 사항', label: '민감정보 제공(이어짐)', x: 552.5, y: 275.6, w: 16.5, h: 14.7 },
      { id: pre + 'c8', page: off + 1, sec: '2-1. 국내 제공에 관한 사항', label: '개인(신용)정보 제공(이어짐)', x: 552.0, y: 333.4, w: 16.4, h: 14.6 },
      { id: pre + 'c9', page: off + 1, sec: '3. 조회에 관한 사항', label: '고유식별정보 조회', x: 546.0, y: 502.1, w: 16.4, h: 14.6 },
      { id: pre + 'c10', page: off + 1, sec: '3. 조회에 관한 사항', label: '민감정보 조회', x: 547.0, y: 536.8, w: 16.4, h: 14.6 },
      { id: pre + 'c11', page: off + 1, sec: '3. 조회에 관한 사항', label: '개인(신용)정보 조회', x: 547.3, y: 632.4, w: 16.5, h: 14.6 }
    ];
  }

  function dbSignCells(pageIndex) {
    return {
      signer: {
        page: pageIndex, x: 246.4, y: 686.2, w: 51.1, h: 42.1, label: '동의자 서명',
        textSize: 13, textBaseline: 714.0, textX: 272.0,
        /* DB손보만: 미성년이라 법정대리인이 서명하는 경우에도 동의자 '서명 또는 날인' 칸이
           비지 않게 피보험자 이름을 이름서명으로 적는다(2026-12-07 지시).
           서명(손글씨·이름)이 있으면 그 서명이 우선이다. */
        nameInSignCell: true,
        nameBox: { x: 246.4, y: 669.0, w: 51.1, h: 17.2, size: 9.5, baseline: 679.6, label: '동의자 성명', alwaysFill: true }
      },
      guardian1: {
        page: pageIndex, x: 297.5, y: 686.2, w: 51.2, h: 42.1, label: '법정대리인(친권자) 서명',
        textSize: 13, textBaseline: 714.0, textX: 323.1,
        nameBox: { x: 297.5, y: 669.0, w: 51.2, h: 17.2, size: 9.5, baseline: 679.6, label: '법정대리인(친권자) 성명' }
      },
      guardian2: {
        page: pageIndex, x: 348.7, y: 686.2, w: 49.6, h: 42.1, label: '법정대리인(친권자)2 서명',
        textSize: 13, textBaseline: 714.0, textX: 373.5,
        nameBox: { x: 348.7, y: 669.0, w: 49.6, h: 17.2, size: 9.5, baseline: 679.6, label: '법정대리인(친권자)2 성명' }
      }
    };
  }

  var FORM_DB = {
    id: 'db-consent',
    insurer: 'db',
    label: 'DB손보',
    company: 'DB손해보험',
    title: 'DB손해보험 [필수] 고객정보관리 및 가입설계를 위한 상세 동의서',
    pages: 2,                     // 한 사람분 2쪽 (파일은 2쪽 또는 두 사람분 4쪽)
    pageOptions: [2, 4],
    pageSize: { width: 595, height: 842 },
    datePrinted: true,            // 작성일은 서류 왼쪽 아래에 인쇄되어 나온다
    fax: '0505-180-7015',
    boxes: dbChecks(0, 'a').concat(dbChecks(2, 'b')),
    sign: dbSignCells(1),         // 2쪽(첫 번째 분)
    sections: [
      { page: 1, sign: dbSignCells(1) },
      { page: 3, sign: dbSignCells(3) }
    ]
  };

  var FORMS = { kb: FORM_KB, meritz: FORM_MERITZ, samsung: FORM_SAMSUNG, db: FORM_DB };
  var FORM_ORDER = ['kb', 'meritz', 'samsung', 'db'];
  var DEFAULT_FORM = 'kb';

  /* 지원은 하지만 아직 좌표가 없는 회사 — 화면에서 안내만 한다 */
  var KNOWN_UNSUPPORTED = {
    hyundai: { label: '현대해상', company: '현대해상' },
    lotte: { label: '롯데손보', company: '롯데손해보험' },
    hanwha: { label: '한화손보', company: '한화손해보험' },
    heungkuk: { label: '흥국화재', company: '흥국화재' }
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

  /* ---------- 회사 알아내기 ---------- */
  function formOf(key) {
    return FORMS[String(key || '').toLowerCase()] || null;
  }

  function formLabel(key) {
    var f = formOf(key);
    if (f) return f.label;
    var u = KNOWN_UNSUPPORTED[String(key || '').toLowerCase()];
    return u ? u.label : '';
  }

  /* PDF 글자·파일명에서 회사 찾기 */
  function detectInsurer(text) {
    var t = String(text || '');
    if (!t) return '';
    if (/삼성화재|삼성화재해상보험/.test(t)) return 'samsung';
    if (/메리츠화재|메리츠/.test(t)) return 'meritz';
    if (/KB손해보험|KB손보|KBinsurance/i.test(t)) return 'kb';
    if (/현대해상/.test(t)) return 'hyundai';
    if (/DB손해보험|DB손보/.test(t)) return 'db';
    if (/롯데손해보험|롯데손보/.test(t)) return 'lotte';
    if (/한화손해보험|한화손보/.test(t)) return 'hanwha';
    if (/흥국화재/.test(t)) return 'heungkuk';
    return '';
  }

  /* 파일명에서 고객명 — 20261206_박정호_삼성화재_가설동.pdf → 박정호 */
  var NAME_SKIP = ['가설동', '체크완료', '합본', '동의서', '보험', '설계', '가입', 'pdf'];
  function nameFromFileName(fileName) {
    var base = String(fileName || '').replace(/\.pdf$/i, '').trim();
    if (!base) return '';
    var tokens = base.split(/[_/\s]+/).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      var raw = tokens[i];
      if (/^\d/.test(raw)) continue;                 // 날짜·쪽수 머리말
      if (/[-~–]$|^[-~–]|^\d+[-~–]\d+/.test(raw)) continue;
      var t = raw.replace(/[^가-힣A-Za-z]/g, '');
      if (!t || t.length < 2 || t.length > 6) continue;
      if (NAME_SKIP.indexOf(t) >= 0) continue;
      if (detectInsurer(t)) continue;                // 회사 이름은 고객명이 아니다
      if (/^\d+명/.test(raw)) continue;
      return t;
    }
    return '';
  }

  /* ---------- PDF 그리기 ---------- */
  /* 체크 표시: 네모 안쪽에 V 자. 가로로 긴 칸(메리츠 40x15)은
     안쪽 정사각형에 맞춰 찍어야 네모 밖으로 삐져나오지 않는다. */
  function tickSegments(box) {
    var b = box;
    var lo = Math.min(box.w, box.h), hi = Math.max(box.w, box.h);
    if (lo > 0 && hi / lo >= 1.35) {
      var s = lo;
      b = {
        x: box.x + (box.w - s) / 2,
        y: box.y + (box.h - s) / 2,
        w: s, h: s
      };
    }
    var x0 = b.x, y0 = b.y, w = b.w, h = b.h;
    return [
      [x0 + 0.19 * w, y0 + 0.53 * h, x0 + 0.42 * w, y0 + 0.83 * h],
      [x0 + 0.42 * w, y0 + 0.83 * h, x0 + 0.82 * w, y0 + 0.22 * h]
    ];
  }

  function pickForm(o) {
    if (o && o.form && typeof o.form === 'object' && o.form.boxes) return o.form;
    var key = String((o && (o.form || o.insurer)) || DEFAULT_FORM).toLowerCase();
    return FORMS[key] || null;
  }

  /**
   * 동의서 PDF 생성
   * @param {object} o
   *   o.PDFLib        window.PDFLib
   *   o.srcBytes      원본 PDF (Uint8Array/ArrayBuffer)
   *   o.fontBytes     (선택) 한글 폰트 TTF — '이름으로 대신' 서명에 사용
   *   o.form          'kb' | 'meritz' | 'samsung' (기본 kb)
   *   o.boxes         { [id]: true|false }  (없으면 전부 체크)
   *   o.date          { year, month, day } | null (null이면 날짜 미기입)
   *   o.nameText / o.nameDataUrl  성명란이 빈 양식에 넣을 고객명
   *   o.marks         { signer: {dataUrl}|{text}|{nameDataUrl|nameText}, guardian1: ... }
   *   o.ink           [r,g,b] 0~1 (기본 검정)
   * @returns {Promise<Uint8Array>}
   */
  async function buildPdf(o) {
    var PDFLib = o.PDFLib;
    if (!PDFLib) throw new Error('pdf-lib을 불러오지 못했습니다.');
    var PDFDocument = PDFLib.PDFDocument, rgb = PDFLib.rgb, StandardFonts = PDFLib.StandardFonts;
    var LineCapStyle = PDFLib.LineCapStyle;

    var form = pickForm(o);
    if (!form) {
      throw new Error('이 회사 양식의 좌표를 아직 준비하지 못했습니다.');
    }

    var src = o.srcBytes instanceof Uint8Array ? o.srcBytes : new Uint8Array(o.srcBytes);
    var doc = await PDFDocument.load(src, { ignoreEncryption: true, updateMetadata: false });
    var pages = doc.getPages();
    if (pages.length < form.pages) {
      throw new Error(form.label + ' 동의서 ' + form.pages + '쪽짜리가 아닙니다. (' + pages.length + '쪽)');
    }

    var ink = o.ink ? rgb(o.ink[0], o.ink[1], o.ink[2]) : rgb(0.06, 0.06, 0.10);
    var keyFont = null;
    async function ensureKeyFont() {
      if (keyFont) return keyFont;
      if (!o.fontBytes || typeof doc.registerFontkit !== 'function') {
        throw new Error('한글 폰트를 넣을 수 없습니다.');
      }
      if (o.fontkit) doc.registerFontkit(o.fontkit);
      keyFont = await doc.embedFont(o.fontBytes, { subset: false });
      return keyFont;
    }

    /* 1) 동의함 체크 */
    var boxes = o.boxes || {};
    form.boxes.forEach(function (b) {
      var on = boxes[b.id] === undefined ? true : !!boxes[b.id];
      if (!on || b.page >= pages.length) return;   // 2쪽짜리 DB 파일엔 3·4쪽 네모가 없다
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

    /* 2) 날짜 20__년 __월 __일 (인쇄된 양식은 form.date 가 없다) */
    if (form.date && o.date && o.date.year && o.date.month && o.date.day) {
      var dp = pages[form.date.page];
      var DH = dp.getHeight();
      var dfont = await doc.embedFont(StandardFonts.Helvetica);
      var slots = form.date.slots;
      [['year', o.date.year], ['month', o.date.month], ['day', o.date.day]].forEach(function (pair) {
        var text = String(pair[1]).trim();
        if (!text) return;
        var slot = slots[pair[0]];
        var size = form.date.size;
        var w = dfont.widthOfTextAtSize(text, size);
        var x = slot.x0 + ((slot.x1 - slot.x0) - w) / 2;
        if (x < slot.x0) x = slot.x0;
        dp.drawText(text, {
          x: x, y: DH - form.date.baseline,
          size: size, font: dfont, color: ink
        });
      });
    }

    /* 3) 성명란이 빈 양식이면 고객명을 서명 옆 성명칸에 넣는다 */
    var sCell = form.sign && form.sign.signer;
    if (sCell && sCell.nameBox && (o.nameText || o.nameDataUrl)) {
      var nb0 = sCell.nameBox;
      var np0 = pages[sCell.page];
      var NH = np0.getHeight();
      if (o.nameDataUrl) {
        var npag = await doc.embedPng(dataUrlToBytes(o.nameDataUrl));
        var nsc = Math.min((nb0.w * 0.85) / npag.width, ((nb0.size ? nb0.size * 0.92 : 12.0)) / npag.height);
        var nw0 = npag.width * nsc, nh0 = npag.height * nsc;
        var nbase0 = (nb0.baseline != null) ? nb0.baseline : nb0.y + nb0.h / 2 + nh0 * 0.35;
        np0.drawImage(npag, {
          x: nb0.x + (nb0.w - nw0) / 2,
          y: NH - nbase0 - nh0 * 0.12,
          width: nw0, height: nh0
        });
      } else {
        var nf = await ensureKeyFont();
        var ntxt = String(o.nameText).trim();
        var nfs = nb0.size || 14;
        var nw = nf.widthOfTextAtSize(ntxt, nfs);
        while (nw > nb0.w * 0.92 && nfs > 8) { nfs -= 0.25; nw = nf.widthOfTextAtSize(ntxt, nfs); }
        var nbase = (nb0.baseline != null) ? nb0.baseline : nb0.y + nb0.h / 2 + nfs * 0.35;
        np0.drawText(ntxt, {
          x: nb0.x + (nb0.w - nw) / 2, y: NH - nbase,
          size: nfs, font: nf, color: ink
        });
      }
    }

    /* 4) 서명칸
       한 장에 서명표가 하나면 o.marks, 두 사람분(2·4쪽)이면 o.sections[i] 를 쓴다. */
    /* nameInSignCell 인 칸(DB손보 동의자)은 그릴 서명이 없으면 fallbackText(피보험자 이름)를
       서명 자리에 이름서명으로 적는다. 다른 회사 칸은 이 플래그가 없어 동작이 그대로다. */
    async function drawMark(cell, m, fallbackText) {
      if (!cell) return;
      m = m || {};
      var drew = false;
      var page2 = pages[cell.page];
      var H2 = page2.getHeight();

      /* 같은 칸 왼쪽에 이름을 함께 적는다 */
      if (m.nameDataUrl && cell.nameBox) {
        var nbx = cell.nameBox;
        var npag2 = await doc.embedPng(dataUrlToBytes(m.nameDataUrl));
        var nscale2 = Math.min((nbx.w * 0.85) / npag2.width, ((nbx.size ? nbx.size * 0.92 : 12.0)) / npag2.height);
        var nw2 = npag2.width * nscale2, nh2 = npag2.height * nscale2;
        var nbase2 = (nbx.baseline != null) ? nbx.baseline : nbx.y + nbx.h / 2 + nh2 * 0.35;
        page2.drawImage(npag2, {
          x: nbx.x + (nbx.w - nw2) / 2,
          y: H2 - nbase2 - nh2 * 0.12,
          width: nw2, height: nh2
        });
      } else if (m.nameText && cell.nameBox) {
        var nbx2 = cell.nameBox;
        var nf2 = await ensureKeyFont();
        var ntxt2 = String(m.nameText).trim();
        var nfs2 = nbx2.size || 14;
        var nw3 = nf2.widthOfTextAtSize(ntxt2, nfs2);
        while (nw3 > nbx2.w * 0.92 && nfs2 > 6) { nfs2 -= 0.25; nw3 = nf2.widthOfTextAtSize(ntxt2, nfs2); }
        var nbase3 = (nbx2.baseline != null) ? nbx2.baseline : nbx2.y + nbx2.h / 2 + nfs2 * 0.35;
        page2.drawText(ntxt2, {
          x: nbx2.x + (nbx2.w - nw3) / 2, y: H2 - nbase3,
          size: nfs2, font: nf2, color: ink
        });
      }

      if (m.dataUrl) {
        drew = true;
        var png = await doc.embedPng(dataUrlToBytes(m.dataUrl));
        var scale = m.isNameSig
          ? Math.min((cell.w * 0.72) / png.width, ((cell.textSize ? cell.textSize * 1.35 : 20)) / png.height)
          : Math.min(cell.w / png.width, cell.h / png.height);
        var w2 = png.width * scale, h2 = png.height * scale;
        var drawX = (m.isNameSig && cell.textX != null)
          ? cell.textX - w2 / 2
          : cell.x + (cell.w - w2) / 2;
        var drawY = (m.isNameSig && cell.textBaseline != null)
          ? H2 - cell.textBaseline - h2 * 0.15
          : H2 - (cell.y + cell.h) + (cell.h - h2) / 2;
        page2.drawImage(png, { x: drawX, y: drawY, width: w2, height: h2 });
      } else if (m.text) {
        drew = true;
        var tf = await ensureKeyFont().catch(function () { return doc.embedFont(StandardFonts.Helvetica); });
        var txt = String(m.text).trim();
        var fs = cell.textSize || Math.min(cell.h * 0.34, 26);
        var tw = tf.widthOfTextAtSize(txt, fs);
        while (tw > cell.w * 0.92 && fs > 6) { fs -= 0.25; tw = tf.widthOfTextAtSize(txt, fs); }
        var baseline = (cell.textBaseline != null)
          ? cell.textBaseline
          : cell.y + cell.h / 2 + fs * 0.35;
        page2.drawText(txt, {
          x: (cell.textX != null) ? cell.textX - tw / 2 : cell.x + (cell.w - tw) / 2,
          y: H2 - baseline,
          size: fs, font: tf, color: ink
        });
      }

      if (!drew && cell.nameInSignCell) {
        var fb = String(fallbackText || '').trim();
        if (!fb) return;
        var fbFont = await ensureKeyFont();
        var fbSize = cell.textSize || Math.min(cell.h * 0.34, 26);
        var fbW = fbFont.widthOfTextAtSize(fb, fbSize);
        while (fbW > cell.w * 0.92 && fbSize > 6) { fbSize -= 0.25; fbW = fbFont.widthOfTextAtSize(fb, fbSize); }
        var fbBase = (cell.textBaseline != null) ? cell.textBaseline : cell.y + cell.h / 2 + fbSize * 0.35;
        page2.drawText(fb, {
          x: (cell.textX != null) ? cell.textX - fbW / 2 : cell.x + (cell.w - fbW) / 2,
          y: H2 - fbBase,
          size: fbSize, font: fbFont, color: ink
        });
      }
    }

    if (form.sections && o.sections && o.sections.length > 1) {
      var secMarks = o.sections || [];
      for (var si = 0; si < form.sections.length; si++) {
        var sec = form.sections[si];
        if (!sec || sec.page == null || sec.page >= pages.length) continue;
        var sm = secMarks[si] || {};
        var keysS = ['signer', 'guardian1', 'guardian2'];
        for (var ks = 0; ks < keysS.length; ks++) {
          var kS = keysS[ks];
          var cellS = sec.sign[kS];
          var mkS = sm[kS];
          if (!cellS) continue;
          if (!mkS && !cellS.nameInSignCell) continue;
          await drawMark(cellS, mkS, kS === 'signer' ? ((mkS && mkS.nameText) || '') : '');
        }
      }
    } else {
      var marks = o.marks || {};
      var keys = ['signer', 'guardian1'];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var cell = form.sign[k];
        var mk = marks[k];
        if (!cell) continue;
        if (!mk && !cell.nameInSignCell) continue;
        await drawMark(cell, mk, k === 'signer' ? ((mk && mk.nameText) || o.nameText || '') : '');
      }
    }

    if (typeof doc.setProducer === 'function') doc.setProducer('가설동 동의서 (v' + VERSION + ')');
    if (typeof doc.setCreationDate === 'function') doc.setCreationDate(new Date());
    if (typeof doc.setModificationDate === 'function') doc.setModificationDate(new Date());

    return await doc.save({ useObjectStreams: false });
  }

  /* ---------- PDF 안의 글자(고객명·팩스번호·회사) 읽기 ----------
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
    if (!name) {
      var nm2 = contentText.match(/\(([가-힣]{2,5})\s*고객님\)/);
      if (nm2) name = nm2[1];
    }
    /* '전민기고객님 (미성년)' 처럼 괄호 없이 붙는 양식 — 나오는 차례대로 사람 목록 */
    var people = [], seen = {};
    var pre = /([가-힣]{2,5})\s*고객님/g, pm;
    while ((pm = pre.exec(contentText))) {
      var pn = pm[1];
      if (seen[pn]) continue;
      seen[pn] = 1;
      var after = contentText.slice(pm.index + pm[0].length, pm.index + pm[0].length + 16);
      people.push({ name: pn, minor: /미성년/.test(after) });
    }
    var pdate = contentText.match(/20\d{2}[.\-]\d{1,2}[.\-]\d{1,2}/);
    var printedDate = '';
    if (pdate) printedDate = pdate[0].replace(/[.]/g, '-');
    var fx = contentText.match(/FAX\s*수신\s*번호\s*[::]\s*([0-9][0-9\-\s]{7,18})/);
    if (fx) fax = fx[1].replace(/\s+/g, '');
    if (!fax) {
      /* '자동반영 FAX번호 0505-166-1001', '동의서 전용 FAX : 0505-180-7015' */
      var fx3 = contentText.match(/FAX\s*[^0-9]{0,12}(0\d{1,3}-\d{3,4}-\d{4})/);
      if (fx3) fax = fx3[1];
    }
    if (!fax) {
      var fx2 = contentText.match(/(0\d{1,3}-\d{3,4}-\d{4})/);
      if (fx2) fax = fx2[1];
    }
    return { name: name, fax: fax, text: contentText, insurer: detectInsurer(contentText), people: people, printedDate: printedDate };
  }

  return {
    VERSION: VERSION,
    FORMS: FORMS,
    FORM_ORDER: FORM_ORDER,
    DEFAULT_FORM: DEFAULT_FORM,
    KNOWN_UNSUPPORTED: KNOWN_UNSUPPORTED,
    formOf: formOf,
    formLabel: formLabel,
    detectInsurer: detectInsurer,
    nameFromFileName: nameFromFileName,
    buildPdf: buildPdf,
    extractInfo: extractInfo,
    todayParts: todayParts,
    tickSegments: tickSegments
  };
});
