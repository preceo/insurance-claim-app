/* ============================================================
   클레임메이트 · 보험금 청구서 자동 작성 (v1.14.4)
   - 암호화: CryptoJS AES-256 (OpenSSL salted, "U2FsdGVkX1..." 형식)
   - PDF: pdf-lib + fontkit + NanumGothic(내장)
   - 저장: localStorage + Google 시트(고객정보·청구이력) 자동 저장
   - v1.5: 구글 시트 연동 패널, 시트 고객 불러오기, 발행 시 자동 기록
   - v1.6: 첨부 사진 가장자리 조정(원근 보정·회전·스캔 보정) — crop.js
   - v1.7: 여러 보험사 동시 선택(토글) → 한 번의 입력·서명·첨부로 보험사별 PDF 발행
   - v1.7.1: 보험사별 카드에 다운로드·공유(모바일팩스)·시트 기록 저장·미리보기·팩스 복사 전체 메뉴
   - v1.7.2: 피클 미니앱 대응 — 브라우저 기본 확인창 대신 앱 내 확인창, 시트 연결을 api/sheet 중계로, 양식 PDF 내장본, 하단 안전 영역 여백
   - v1.8.0: 계약자·수익자 분리 입력(2단계) · 직전 계약자 자동 추천 · 계약자 서명(4단계 2명분) · 계약자/피보험자/수익자 필드 분리 기입
   - v1.8.1: 메리츠화재 1p 예금주 주민번호·피보험자와의 관계 기입 · 하단 성명·서명 칸 중앙 정렬
   - v1.8.3: 청구이력 개별 삭제(🗑) · 이 기기 기록 비우기
   - v1.9.0: 청구이력 진행상태 대시보드(이번 달·상태별 건수 칩) · 통합 검색 · 카드별 상태 변경·진행 메모
   - v1.10.0: 고객 가족 대표(familyHead) 입력·배지·검색 · 동명이인 확인(생년·성별 태그, ⚠️ 동명이인 배지, 중복 등록 확인창, 주소 요약)
   - v1.10.1: 고객 등록·수정 때 구글 시트 고객정보 탭에 즉시 반영(POST action=saveCustomer) · 실패해도 이 기기 저장은 유지하고 안내
   - v1.10.4: 사진 보정을 모바일팩스 1비트 출력에 맞춰 종이 순백 클리핑·먼지 제거, 자동 테두리를 종이 안쪽으로 · 기본 모드 '선명한 문서'
   - v1.11.0: 5단계 필요 서류 체크리스트 — 청구 유형·진료비 금액대·보험사별 기준으로 필수/확인 서류를 자동 표시,
              항목 터치로 미첨부→준비됨→해당없음, 첨부 파일명으로 자동 체크, 빠진 필수 서류 한 줄 경고(차단 없음)
   - v1.12.0: 구글 시트 개인정보 전면 암호화 — 주민번호·전화번호·주소·계좌번호·직업·메모·병원명·진단명을
              마스킹 표시값 + AES-256 암호문(암호화데이터 열)으로만 저장, 예전 평문 행 일괄 암호화 버튼
   - v1.12.2: 첨부 배치 — 가로로 긴 문서(세부내역서 등)는 90도 돌려 세로 A4를 꽉 채우고,
              여백을 12pt 로 줄임(모바일팩스에 사진을 직접 보낸 방식과 같게). 보정 결과는 무손실 PNG
   - v1.12.3: 보상안내 받으실 분 — 계약자·피보험자를 고르면 성명·연락처가 자동으로 채워지고
              직접 고칠 수 있는 칸을 넣음(기타는 직접 입력). 삼성화재 1p 보상관련 안내처의
              보험금 수령인 성명·휴대폰과 안내방법(기본 문자메시지) V 를 기재
   - v1.12.4: 삼성화재 청구 팩스번호 변경 0505-161-1166 → 0505-162-0872 (templates/forms.json)
   - v1.12.5: 시트 평문 복원(일괄 복호화) — 암호화데이터를 지금 마스터 비밀번호로 풀어
              시트에 평문 원문을 되돌리고 암호화데이터·식별해시 열을 비운다 (Apps Script 재배포 불필요)
   - v1.12.6: 청구서 PDF 전화번호를 하이픈으로 구분(010-1234-5678·02-123-4567·0505-123-4567).
              한 칸에 번호 전체를 찍는 양식에만 적용하고, 칸이 나뉘었거나 '-'가 인쇄된 양식은 그대로 둔다
   - v1.12.7: 시트 암호화 범위 확대 — 이름(고객정보: 이름·가족대표 / 청구이력: 이름) 말고는
              주민번호·전화번호·주소·직업·은행명·계좌번호·메모·보험사·치료구분·사고일·병원명·진단명·
              진행상태·진행메모를 모두 🔒 표시 + AES-256 암호문으로만 저장 (Apps Script 재배포 불필요)
   - v1.12.9: 청구이력 시트의 사고일은 가리지 않는다 — 시트 F열에 항상 YYYY-MM-DD 숫자로 남기고
              (암호문에도 함께 담아 둠), 일괄 암호화가 예전에 🔒 로 가려 둔 사고일도 숫자로 되돌린다
   - v1.13.0: PDF 열기 비밀번호(기본 552300) + 구글 드라이브 자동 저장 — 드라이브 보관용 잠금본을
              브라우저 안에서만 만들어(외부 전송 없음, 팩스·공유용은 예전처럼 평문) 발행하면
              드라이브 '보험금 청구' 폴더에 YYYYMMDD_피보험자_보험사.pdf(사고일 기준)로 올린다.
              설정에서 비밀번호를 바꿀 수 있다(기본은 항상 552300)
   - v1.14.0: (1) 5단계 첨부에 이미지·PDF **드래그 앤 드롭** 영역(파일 선택 버튼은 그대로)
              (2) PC 6단계 **📱 모바일 발송용 임시저장** → 드라이브 '보험금 청구/_모바일발송대기'에
                  평문 PDF + 시트 '모바일발송대기' 목록 → 핸드폰 상단 **📱 모바일 발송 대기**에서
                  목록을 골라 팩스번호 복사·📤 공유(모바일팩스) → 공유가 끝나면 임시 파일 자동 삭제
   - v1.14.1: 현대해상 1p·5p 수정 — 피보험자·계약자 성명과 예금주를 칸 가운데로, 안내방법 '문자' 기본 체크,
              치료경위에서 '[진단명]' 접두어를 빼고 줄을 조금 위로 올려 아래 경계선·교통사고 칸을 가리지 않게,
              5p 동의일자(2026/12/09)와 동의자 본인 성명·서명, 만 14세 미만이면 법정대리인 성명·서명까지 기재
   - v1.14.2: 현대해상 1p '보험금 처리안내' 의 성명·연락처 — 안내대상(계약자·피보험자)을 고르면 그 사람 성명을
              칸 가운데에, 연락처를 점선 11칸에 한 자리씩(02-1234-5678 같은 10자리는 인쇄된 '-' 묶음에 맞춰) 기재
   - v1.14.3: KB손보 1p 사고(내원)경위 — 글자를 조금 크게(9.5→11.5pt), 왼쪽·위 경계선에서 조금 떨어뜨림,
              진단명 — 같은 크기(11.5pt)로 키우고 진단명 칸 가로·세로 가운데 정렬.
              5단계 자동 테두리 — 흰 바탕 위 흰 종이(스캔·캡처)에서 표 안쪽 테두리를 종이 경계로 잡아
              제목·등록번호·서명을 잘라 먹던 문제 수정(사각형 밖에 글자가 남으면 사진 전체를 문서로)
   - v1.14.4: 5단계 자동 테두리 — 종이가 사진을 꽉 채운 보통의 휴대폰 촬영본에서 밝은 영역이 화면의 95%를
              넘으면 후보에서 빠져(감지 실패) 남은 표 격자가 문서로 잡히던 문제 수정. 밝은 영역이 사진을
              덮으면 곧바로 사진 전체를 문서로 보고, 변 바깥이 종이 색 + 글자면(위를 12% 넘게 잘라 먹은
              경우 포함) 사진 전체로 되돌린다. 모달 제목 옆에 버전(v1.14.4) 표시 — 옛 파일 캐시 확인용
   - v1.15.1: 청구 대기 카드 문구 다듬기 — 상태 이동 버튼을 '시작 전으로·청구 완료로·진행 중으로·지급 완료로'
              (받침에 맞는 조사)로, 사유 끝의 통원·입원·수술·진단을 3단계 치료형태 칩에도 반영, 중복 배지 제거
   - v1.15.2: 청구 중 표시줄을 목록 위로 올려 1단계에서도 바로 보이게
   - v1.15.3: 시트 스크립트를 아직 새 버전으로 배포하지 않았을 때 안내를 첫 화면에 또렷하게
   - v1.16.0: 청구 대기 · 진행 상황에서 **직접 등록 · 수정 · 삭제 · 메모** —
              헤더의 ＋등록으로 고객명·사유(통원/입원/수술/진단 칩)·보험사(여러 곳)·예정일·메모를 넣어
              시트 '청구대기' 탭에 바로 쌓고, 카드의 ✏수정으로 보험사 추가·사유·예정일·메모를 고치고
              (청구 시작 뒤에도 가능), 🗑삭제로 해당 행을 지운다(확인창 한 번).
              시트에 못 보낼 때는 이 기기에 저장하고 '이 기기에만' 배지로 보이며, 연결되면 다시 올린다.
              (시트 스크립트 v1.12.0 — addPending·editPending·deletePending)
   - v1.15.0: 첫 화면(1단계 앞)에 **청구 대기 · 진행 상황** — 시트 '청구대기' 탭을 읽어
              ① 시작 전(ready) ② 청구 완료(filed) ③ 진행 중(reviewing) ④ 지급 완료(paid) 네 단계로 묶어
              보여 주고, 위에 상태별 건수를 한 줄로 요약한다. 카드를 누르면 이름·사유·보험사가 채워진 채
              1단계부터 청구가 시작되고, 청구이력을 시트에 기록하는 순간 그 건이 '청구 완료'로 올라간다.
              카드에서 다음 단계·되돌리기를 누르면 시트 상태 열에 바로 저장한다(시트 스크립트 v1.11.0 필요 —
              배포 전에는 이 기기에만 저장하고 나중에 다시 시도). 청구 완료·진행 중이 7일/14일 지나면
              '확인 필요' 배지로 눈에 띄게 한다.
   ============================================================ */
(function () {
  'use strict';

  const LS_SETTINGS = 'cm.settings.v1';
  const LS_CUSTOMERS = 'cm.customers.v1';
  const LS_CLAIMS = 'cm.claims.v1';
  const LS_CONTRACTORS = 'cm.contractors.v1';   // 피보험자별 직전 계약자 (v1.8)
  const LS_HIST_HIDDEN = 'cm.histHidden.v1';    // 화면에서 감춘 청구이력 id (v1.8.3)
  const LS_QUEUE_CACHE = 'cm.queue.cache.v1';   // 마지막으로 받은 청구대기 목록 (v1.15.0)
  const LS_QUEUE_OVR = 'cm.queue.over.v1';      // 시트에 못 보낸 상태 변경 (v1.15.0)
  const LS_QUEUE_LOCAL = 'cm.queue.local.v1';   // 시트에 못 넣은 직접 등록 건 (v1.16.0)
  const LS_QUEUE_EDIT = 'cm.queue.edit.v1';     // 시트에 못 보낸 내용 수정 (v1.16.0)
  const LS_QUEUE_DEL = 'cm.queue.del.v1';       // 시트에서 못 지운 삭제 표시 (v1.16.0)
  const CANARY_TEXT = 'CM-PILOT-OK';
  const DEFAULT_MASTER = '1234';
  const APP_VERSION = '1.17.2';
  const DEFAULT_PDF_PW = '552300';     // PDF 열기 비밀번호 기본값 (대표님 지정, v1.13.0)
  const DRIVE_FOLDER = '보험금 청구';   // 드라이브 보관 폴더 이름 (v1.13.0)
  const MOBILE_FOLDER = '_모바일발송대기';   // 그 아래 PC→폰 임시 평문 PDF 폴더 (v1.14.0)
  // 청구 진행상태 4단계 (v1.9.0) — 실무에서 쓰는 순서대로
  const CLAIM_STATUS = ['접수완료', '심사중', '서류보완', '지급완료'];
  const STATUS_CLASS = {
    '접수완료': 'st-received', '심사중': 'st-review', '서류보완': 'st-hold', '지급완료': 'st-done'
  };
  const RECENT_LIMIT = 8;      // 검색어가 없을 때 보여줄 최근 청구 고객 수
  const SEARCH_LIMIT = 30;     // 검색 결과 최대 렌더링 수

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const state = {
    step: 1,
    view: 'queue',         // queue = 청구 대기 화면 / claim = 청구서 작성 (v1.17.0)
    templates: [],
    template: null,        // 대표 양식(선택한 첫 보험사) — 2~5단계 UI 기준
    selectedIds: [],       // 선택한 보험사 id (선택 순서 유지)
    customers: [],
    selectedId: null,
    master: null,          // 잠금 해제 시에만 메모리에 보관
    settings: {
      appsUrl: '', sheetUrl: '', sheetAuto: true, canary: '', repo: 'preceo/insurance-claim-app',
      pdfPw: DEFAULT_PDF_PW,   // 드라이브 보관용 PDF 열기 비밀번호 (v1.13.0)
      driveAuto: true          // 발행하면 드라이브에도 자동 저장 (v1.13.0)
    },
    claims: {},            // 그룹별 선택값
    signature: null,       // PNG dataURL (피보험자)
    signature2: null,      // PNG dataURL (보험수익자 별도 서명)
    attachments: [],
    pdfBlob: null,
    pdfName: '',
    fontBytes: null,
    result: null,
    results: [],           // 보험사별 발행 결과 [{ tpl, blob, name, pages, bytes, rec }]
    opts: {                // 1페이지 기재 옵션
      include: { company: false, dept: false, job: false, address: false },
      recipient: ['contractor'],   // contractor | insured | other
      notify: ['문자메시지'],       // 보상안내 방법(양식에 notify 칸이 있는 보험사만 찍힌다, v1.12.3)
      accountMode: 'direct',       // auto | direct
      contractorSame: true,        // 계약자·수익자 = 피보험자 (v1.8)
      contractorAccount: true      // 수익자 계좌도 계약자 계좌 사용 (v1.8)
    },
    contractor: {          // 분리 입력한 계약자 (메모리에만 보관)
      name: '', rrn: '', relation: '', phone: '', bank: '', account: '', holder: ''
    },
    recipientAuto: { name: '', phone: '' },   // 보상안내 받으실 분에 마지막으로 자동 채운 값 (v1.12.3)
    contractorMap: {},      // 피보험자키 → 직전 계약자 { name, rrnEnc, relation, bank, account, holder, at }
    suggest: null,          // 지금 띄울 직전 계약자 추천 { name, rrn, relation, bank, account, holder, source }
    contractorFor: null,    // 지금 계약자 입력이 묶인 피보험자 id
    consent: { all: true, groups: {} },  // 상세 동의서(2~5p) '동의함' 체크
    docCheck: { manual: {}, nonBenefit: false, amount: '' },  // 5단계 필요 서류 체크리스트 (v1.11.0) — manual: 사용자가 직접 고른 상태
    claimLog: [],          // 발행한 청구 이력(localStorage)
    hist: { open: false, customerId: null, q: '', status: '', period: 'all' },   // status·period: v1.9.0 대시보드 필터
    histHidden: [],        // 시트에서 온 이력 중 화면에서 감춘 id (v1.8.3)
    lastClaimId: null,     // 방금 발행한 청구 (시트 저장과 연결)
    sheet: {               // 구글 시트에서 불러온 데이터
      customers: [], history: [], view: 'customers',
      loadedAt: '', online: null, historyAt: 0, version: '',
      loading: false,      // 자동 불러오기 진행 중 (v1.10.2)
      autoTried: false     // 이번 실행에서 자동 불러오기를 한 번 시도했는지
    },
    mobile: {              // 📱 모바일 발송 대기 (v1.14.0)
      items: [], openId: null, loadedAt: 0, loading: false, busy: ''
    },
    queue: {               // 청구 대기 · 진행 상황 (v1.15.0)
      items: [], loadedAt: 0, loading: false, error: '', version: '',
      filter: '', showPaid: false,
      editing: null,         // 지금 고치는 카드 건 (null 이면 새 등록) — v1.16.0
      qSel: [],              // 모달에서 고른 보험사 id (v1.16.0)
      flushTried: 0          // 이번 실행에서 시트로 못 보낸 건을 다시 올려 본 횟수 (v1.16.0)
    },
    queueClaim: null       // 지금 청구 중인 대기 건 (v1.15.0)
  };

  /* ---------------- 유틸 ---------------- */
  function toast(msg, ms) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), ms || 2200);
  }

  /* ---------------- 확인 대화상자 ----------------
     브라우저 기본 확인창은 피클 미니앱에서 항상 '취소'로 답하므로
     웹·미니앱 모두에서 똑같이 동작하는 앱 안의 확인창을 쓴다. */
  function askConfirm(message, opts) {
    const o = opts || {};
    const modal = $('#confirmModal');
    const okBtn = $('#confirmOk');
    const cancelBtn = $('#confirmCancel');
    if (!modal || !okBtn || !cancelBtn) return Promise.resolve(false);
    return new Promise((resolve) => {
      const titleEl = $('#confirmTitle');
      const msgEl = $('#confirmMsg');
      if (titleEl) titleEl.textContent = o.title || '확인';
      if (msgEl) msgEl.textContent = message;
      okBtn.textContent = o.okText || '확인';
      okBtn.classList.toggle('btn-danger', !!o.danger);
      okBtn.classList.toggle('btn-primary', !o.danger);
      cancelBtn.textContent = o.cancelText || '취소';
      modal.classList.remove('hidden');
      let done = false;
      function finish(v) {
        if (done) return;
        done = true;
        modal.classList.add('hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(v);
      }
      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onBackdrop(e) { if (e.target === modal) finish(false); }
      function onKey(e) { if (e.key === 'Escape') finish(false); }
      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      setTimeout(() => { try { okBtn.focus(); } catch (e) { /* ignore */ } }, 60);
    });
  }
  function fmtSize(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }
  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function ymdDot(iso) { return (iso || '').replace(/-/g, '.'); }
  /* ---------------- 날짜 정규화 (v1.12.8) ----------------
     시트의 날짜 칸을 Apps Script(readRows_)가 Date 객체로 읽어 String(Date) 로 돌려주면
     'Mon Dec 07 2026 09:00:00 GMT+0900 (한국 표준시)' 같은 영문 요일·표준시가 붙은 글자가 온다.
     그 글자가 청구이력·암호문·시트에 다시 저장되면 날짜로 읽히지 않고, 청구서 날짜 칸도 깨진다.
     들어오는 모양이 무엇이든 한국 기준 'YYYY-MM-DD' 하나로 맞춘다. */
  const MONTH_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function ymdOf(y, m, d) {
    const yy = Number(y), mm = Number(m), dd = Number(d);
    if (!yy || yy < 1900 || yy > 2200) return '';
    if (!mm || mm < 1 || mm > 12) return '';
    if (!dd || dd < 1 || dd > 31) return '';
    return yy + '-' + padNum(mm) + '-' + padNum(dd);
  }
  function normalizeDateKR(v) {
    if (v == null) return '';
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return '';
      return ymdOf(v.getFullYear(), v.getMonth() + 1, v.getDate());   // 기기 시간대(한국) 기준 날짜
    }
    const raw = String(v).trim();
    if (!raw) return '';
    let m;
    // 2026-12-07 · 2026.12.07 · 2026. 12. 7 · 2026/12/7
    if ((m = raw.match(/^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?$/))) return ymdOf(m[1], m[2], m[3]);
    // 20261207
    if ((m = raw.match(/^(\d{4})(\d{2})(\d{2})$/))) return ymdOf(m[1], m[2], m[3]);
    // 2026-12-07T09:00:00Z · 2026-12-07 09:00:00+09:00 — 시각이 붙은 값은 한국 시간으로 바꿔 날짜를 고른다
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(raw)) {
      const t = Date.parse(raw);
      if (!isNaN(t)) {
        const d = new Date(t + 9 * 3600 * 1000);
        return ymdOf(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      }
    }
    // 'Mon Dec 07 2026 09:00:00 GMT+0900 (한국 표준시)' · 'Dec 07, 2026' · 'Mon, 07 Dec 2026'
    if ((m = raw.match(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
      const mo = MONTH_EN[m[1].toLowerCase()];
      if (mo) return ymdOf(m[3], mo, m[2]);
    }
    if ((m = raw.match(/(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})/))) {
      const mo = MONTH_EN[m[2].toLowerCase()];
      if (mo) return ymdOf(m[3], mo, m[1]);
    }
    return '';
  }
  /* 날짜로 읽히면 'YYYY-MM-DD', 못 읽으면 원래 글자를 그대로 둔다 (값을 잃지 않게) */
  function normDateKeep(v) {
    const n = normalizeDateKR(v);
    if (n) return n;
    return String(v == null ? '' : v).trim();
  }
  function digitsOnly(s) { return (s || '').replace(/\D/g, ''); }
  function maskRrn(rrn) {
    const d = digitsOnly(rrn);
    if (d.length < 7) return '••••••-•••••••';
    return d.slice(0, 6) + '-' + d[6] + '******';
  }
  function prettyRrn(rrn) {
    const d = digitsOnly(rrn);
    if (d.length !== 13) return d;
    return d.slice(0, 6) + '-' + d.slice(6);
  }
  /* 전화번호를 한국 표준 하이픈 형식으로 (v1.12.6) — 청구서 PDF의 한 칸짜리 연락처 칸에 쓴다
     010-1234-5678 · 02-123-4567 · 02-1234-5678 · 031-123-4567 · 031-1234-5678 · 0505-123-4567 · 1588-1234
     이미 '-'로 구분된 번호나 규칙을 모르는 길이는 손대지 않는다(중복 하이픈·엉뚱한 끊김 방지) */
  function formatPhoneKR(v) {
    const raw = String(v == null ? '' : v).trim();
    if (!raw) return '';
    if (raw.indexOf('-') >= 0) return raw;                      // 이미 구분된 번호는 그대로
    if (/[^0-9\s.()]/.test(raw)) return raw;                    // 숫자·공백·괄호·점 외 글자가 섞이면 그대로
    const d = digitsOnly(raw);
    if (!d) return raw;
    if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4);            // 1588-1234
    if (d.length === 9) {
      if (d.slice(0, 2) === '02') return '02-' + d.slice(2, 5) + '-' + d.slice(5);   // 02-123-4567
      return raw;
    }
    if (d.length === 10) {
      if (d.slice(0, 2) === '02') return '02-' + d.slice(2, 6) + '-' + d.slice(6);   // 02-1234-5678
      return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);      // 031-123-4567
    }
    if (d.length === 11) {
      if (d.slice(0, 4) === '0505' || d.slice(0, 4) === '0502' || d.slice(0, 4) === '0503'
        || d.slice(0, 4) === '0504' || d.slice(0, 4) === '0506' || d.slice(0, 4) === '0507') {
        return d.slice(0, 4) + '-' + d.slice(4, 7) + '-' + d.slice(7);    // 0505-123-4567
      }
      return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);      // 010-1234-5678
    }
    if (d.length === 12) return d.slice(0, 4) + '-' + d.slice(4, 8) + '-' + d.slice(8);   // 0505-1234-5678
    return raw;
  }
  function safeFile(name) {
    return (name || 'claim').replace(/[\\/:*?"<>|\s]+/g, '_');
  }

  /* ---------------- 암호화 ---------------- */
  const crypt = {
    enc(plain, pass) { return CryptoJS.AES.encrypt(String(plain), String(pass)).toString(); },
    dec(cipher, pass) {
      try {
        const s = CryptoJS.AES.decrypt(String(cipher), String(pass)).toString(CryptoJS.enc.Utf8);
        return s || null;
      } catch (e) { return null; }
    }
  };
  function verifyMaster(pass) {
    if (!state.settings.canary) return false;
    return crypt.dec(state.settings.canary, pass) === CANARY_TEXT;
  }

  /* ---------------- 시트 개인정보 마스킹 · 암호화 (v1.12.0 → v1.12.9) --------------
     시트에는 '이름'과 날짜(사고일 포함) 말고는 원문을 남기지 않는다 (v1.12.7 에서 범위를 넓혔다).
       · 고객정보 탭 — 남기는 칸: 이름 · 가족대표 · 등록일·수정일(날짜) · 식별해시 · 암호화데이터
         가리는 칸: 주민등록번호·전화번호(빈 칸), 주소·직업·은행명·계좌번호·메모('🔒 암호화됨')
       · 청구이력 탭 — 남기는 칸: 이름 · 접수일자·등록시각(날짜/시각) · 사고일(YYYY-MM-DD) · 암호화데이터
         가리는 칸: 주민등록번호(빈 칸), 보험사·치료구분·병원명·진단명·메모·진행상태·진행메모('🔒 암호화됨')
       · 사고일(v1.12.9)  시트 F열에 'YYYY-MM-DD' 숫자로 남긴다(사용자 결정). 암호문에도 함께 담아 두어
                          잠금 해제 후 목록·재청구에서 그대로 복원되고, 예전에 🔒 로 가려 둔 행도 되돌릴 수 있다.
       · 암호화데이터 열  위 원문 전부를 AES-256(마스터 비밀번호)으로 암호화한 JSON 문자열 (v: 2)
       · 식별해시 열      같은 고객 행을 다시 찾기 위한 HMAC-SHA256(주민+전화, 마스터) 앞 32자
                          (되돌릴 수 없어 원문을 알아낼 수 없음)
     주민등록번호·전화번호 칸을 비워 두는 이유: Apps Script(findCustomerRow_)는 이름이 같을 때 그
     칸의 글자를 그대로 비교하므로, 모두 같은 '🔒' 로 채우면 동명이인 행을 잘못 덮어쓴다.
     같은 사람은 식별해시(또는 기억해 둔 행 번호)로 찾는다.
     복호화 키는 이 기기의 마스터 비밀번호뿐이라, 시트나 웹앱 URL이 새도 원문은 읽히 않는다. */
  const MASK_TEXT = '🔒 암호화됨';
  const ENC_SCHEME = 2;              // 2 = v1.12.7 기준(이름·날짜 말고 전부 암호화. 사고일은 v1.12.9 부터 숫자로 남김)
  const SHEET_ENC_FIELDS = ['rrn', 'phone', 'address', 'job', 'bank', 'account', 'memo',
    'hospital', 'diagnosis', 'insurer', 'treatType', 'accidentDate', 'status', 'statusMemo'];
  // 시트에 원문이 남으면 안 되는 칸 (이름·날짜 말고 전부)
  // 사고일은 v1.12.9 부터 시트 칸에 'YYYY-MM-DD' 로 남기므로 여기에 넣지 않는다(넣으면 매번 '평문 행'으로 잡힌다)
  const SENSITIVE_COLS = {
    customers: ['rrn', 'rrnText', 'phone', 'address', 'job', 'bank', 'account', 'memo'],
    history: ['rrn', 'rrnText', 'insurer', 'treatType', 'hospital', 'diagnosis',
      'memo', 'status', 'statusMemo']
  };

  function isMaskText(v) { return String(v == null ? '' : v).indexOf(MASK_TEXT) >= 0; }
  /* 시트 표시값 — 값이 있으면 '🔒 암호화됨', 없으면 빈 칸 */
  function maskSheetText(v) { return String(v == null ? '' : v).trim() ? MASK_TEXT : ''; }

  /* 같은 고객 행을 찾기 위한 복원 불가 해시 — 마스터 비밀번호를 모르면 만들 수 없다.
     pass 를 주면 그 비밀번호로 만든다 (비밀번호를 바꿀 때 예전 키로 다시 만드는 데 쓴다). */
  function sheetKeyHash(rrn, phone, pass) {
    const key = pass || state.master;
    if (!key) return '';
    const src = digitsOnly(rrn) + '|' + digitsOnly(phone);
    if (src === '|') return '';
    try { return CryptoJS.HmacSHA256(src, String(key)).toString().slice(0, 32); } catch (e) { return ''; }
  }
  function encSheetData(plain, pass) {
    const key = pass || state.master;
    if (!key || !plain) return '';
    const out = {};
    let any = false;
    SHEET_ENC_FIELDS.forEach((k) => {
      const v = String(plain[k] == null ? '' : plain[k]).trim();
      if (v) { out[k] = v; any = true; }
    });
    if (!any) return '';
    out.v = ENC_SCHEME;              // 어느 기준으로 만든 암호문인지 (예전 암호문을 새 기준으로 올릴 때 쓴다)
    try { return crypt.enc(JSON.stringify(out), key); } catch (e) { return ''; }
  }
  function decSheetData(cipher, pass) {
    const key = pass || state.master;
    if (!cipher || !key) return null;
    const raw = crypt.dec(cipher, key);
    if (!raw) return null;
    try { const o = JSON.parse(raw); return (o && typeof o === 'object') ? o : null; } catch (e) { return null; }
  }
  /* 시트에 쓸 표시값 — 원문은 encPayload 로만 나간다.
     주민등록번호·전화번호는 빈 칸으로 둔다 (이름이 같은 행을 잘못 덮어쓰지 않도록). */
  function maskedSheetFields(p) {
    const o = p || {};
    return {
      rrn: '',
      phone: '',
      address: maskSheetText(o.address),
      job: maskSheetText(o.job),
      bank: maskSheetText(o.bank),
      account: maskSheetText(o.account),
      memo: maskSheetText(o.memo)
    };
  }
  /* 청구이력 표시값 — 보험사·치료구분·진행상태·진행메모까지 가린다.
     사고일만은 가리지 않고 'YYYY-MM-DD' 숫자로 시트에 남긴다 (v1.12.9) */
  function maskedHistoryFields(p) {
    const o = p || {};
    return {
      rrn: '',
      insurer: maskSheetText(o.insurer),
      treatType: maskSheetText(o.treatType),
      accidentDate: normDateKeep(o.accidentDate),
      hospital: maskSheetText(o.hospital),
      diagnosis: maskSheetText(o.diagnosis),
      memo: maskSheetText(o.memo),
      status: maskSheetText(o.status),
      statusMemo: maskSheetText(o.statusMemo)
    };
  }

  /* 암호문에 없는 값은 시트의 표시 칸에서 가져온다
     (v1.12.6 까지의 암호문에는 보험사·진행상태 등이 없어서, 올릴 때 그 칸의 평문을 쓴다) */
  function plainFieldOf(p, key, colValue) {
    const v = String((p && p[key]) == null ? '' : p[key]).trim();
    if (v) return v;
    const c = String(colValue == null ? '' : colValue).trim();
    return (c && !isMaskText(c)) ? c : '';
  }

  /* 시트 고객 행 → 새 기준의 mask·암호문·식별해시 (평문 칸이 남은 옛 행도 함께 올린다) */
  function customerEncryptionOf(row, pass) {
    const o = row || {};
    const dec = decSheetData(o.enc, pass);
    const p0 = dec || {};
    const p = {
      rrn: digitsOnly(plainFieldOf(p0, 'rrn', o.rrnText || o.rrn)),
      phone: plainFieldOf(p0, 'phone', o.phone),
      address: plainFieldOf(p0, 'address', o.address),
      job: plainFieldOf(p0, 'job', o.job),
      bank: plainFieldOf(p0, 'bank', o.bank),
      account: plainFieldOf(p0, 'account', o.account),
      memo: plainFieldOf(p0, 'memo', o.memo)
    };
    const m = maskedSheetFields(p);
    return {
      plain: p,
      decrypted: !!dec,
      values: {
        '주민등록번호': m.rrn, '전화번호': m.phone, '주소': m.address, '직업': m.job,
        '은행명': m.bank, '계좌번호': m.account, '메모': m.memo
      },
      enc: encSheetData(p, pass),
      hash: sheetKeyHash(p.rrn, p.phone, pass)
    };
  }

  /* 시트 청구이력 행 → 새 기준의 mask·암호문 (override 로 진행상태·진행메모를 바꿔 다시 만든다) */
  function historyEncryptionOf(row, pass, override) {
    const o = row || {};
    const dec = decSheetData(o.enc, pass);
    const p0 = dec || {};
    const p = {
      rrn: digitsOnly(plainFieldOf(p0, 'rrn', o.rrnText || o.rrn)),
      insurer: plainFieldOf(p0, 'insurer', o.insurer),
      treatType: plainFieldOf(p0, 'treatType', o.treatType),
      accidentDate: normDateKeep(plainFieldOf(p0, 'accidentDate', o.accidentDate)),
      hospital: plainFieldOf(p0, 'hospital', o.hospital),
      diagnosis: plainFieldOf(p0, 'diagnosis', o.diagnosis),
      memo: plainFieldOf(p0, 'memo', o.memo),
      status: plainFieldOf(p0, 'status', o.status),
      statusMemo: plainFieldOf(p0, 'statusMemo', o.statusMemo)
    };
    if (override) Object.assign(p, override);
    const m = maskedHistoryFields(p);
    return {
      plain: p,
      decrypted: !!dec,
      values: {
        '주민등록번호': m.rrn, '보험사': m.insurer, '치료구분': m.treatType, '사고일': m.accidentDate,
        '병원명': m.hospital, '진단명': m.diagnosis, '메모': m.memo,
        '진행상태': m.status, '진행메모': m.statusMemo
      },
      enc: encSheetData(p, pass)
    };
  }

  /* 이 행을 새 기준(이름·날짜 말고 전부 암호화)으로 다시 암호화해야 하는가
     · 암호문이 없고 원문 칸이 남아 있으면 대상
     · 암호문이 v1.12.6 이하 기준(v 마커 없음)이면 대상
     · 암호키가 달라 못 푸는 행은 건드리지 않는다 */
  function encNeedsUpgrade(o, kind) {
    const row = o || {};
    const cols = SENSITIVE_COLS[kind] || [];
    const stillOpen = (k) => {
      const v = String(row[k] == null ? '' : row[k]).trim();
      return !!v && !isMaskText(v);
    };
    const enc = String(row.enc || '').trim();
    if (!enc) return cols.some(stillOpen);
    if (!state.master) return false;          // 잠금 상태에서는 판단하지 않는다
    const p = decSheetData(enc);
    if (!p) return false;                     // 암호키가 다른 행 — 그대로 둔다
    if (Number(p.v) !== ENC_SCHEME) return true;
    return cols.some(stillOpen);
  }
  function sheetRowIsPlain(c) { return encNeedsUpgrade(c, 'customers'); }    // 이름은 v1.12.0 부터 쓰던 이름
  /* v1.12.7~1.12.8 에서 🔒 로 가려 둔 사고일 — 암호문에 날짜가 있으면 시트 칸을 숫자로 되돌린다 (v1.12.9) */
  function historyDateHidden(o) {
    const row = o || {};
    if (!isMaskText(row.accidentDate)) return false;
    const enc = String(row.enc || '').trim();
    if (!enc || !state.master) return false;
    const p = decSheetData(enc);
    return !!(p && normDateKeep(p.accidentDate));
  }
  function historyRowIsPlain(h) { return encNeedsUpgrade(h, 'history') || historyDateHidden(h); }

  /* 시트 스크립트 버전 — v1.8.0 미만은 암호화 열을 모르므로 시트 저장을 막는다 */
  function versionAtLeast(v, min) {
    const a = String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
    const b = String(min || '').split('.').map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i] || 0;
      const y = b[i] || 0;
      if (x !== y) return x > y;
    }
    return true;
  }
  function sheetVersionTooOld() {
    const v = String(state.sheet.version || '').trim();
    if (!v) return false;                 // 버전을 못 읽으면 막지 않는다 (연결 오류는 따로 안내)
    return !versionAtLeast(v, '1.8.0');
  }
  async function ensureSheetVersion() {
    if (!state.sheet.version) {
      try {
        const res = await api.ping();
        if (res && res.ok && res.version) state.sheet.version = String(res.version);
      } catch (e) { /* 확인 실패는 무시 */ }
    }
    return !sheetVersionTooOld();
  }
  /* 드라이브 저장(savePdf)은 Apps Script v1.9.0 부터 있습니다.
     버전을 알고 그보다 낮으면 자동 저장은 건너뛰고(매번 실패 안내가 뜨지 않게), 버튼으로 누를 때 안내합니다. */
  function driveSaveSupported() {
    const v = String(state.sheet.version || '').trim();
    if (!v) return true;                 // 버전을 못 읽으면 시도하고, 실패하면 그때 안내
    return versionAtLeast(v, '1.9.0');
  }
  /* 📱 모바일 발송 대기(saveMobile·mobilePending·mobilePdf·deleteMobilePending)는 앱스 스크립트 v1.10.0 부터 */
  function mobileSaveSupported() {
    const v = String(state.sheet.version || '').trim();
    if (!v) return true;
    return versionAtLeast(v, '1.10.0');
  }
  function mobileScriptOldMsg() {
    return '시트 스크립트가 v' + (state.sheet.version || '?') + ' 입니다 — v1.10.0 으로 다시 배포해야 폰으로 넘길 수 있습니다.';
  }
  function sheetOldScriptMsg() {
    return '시트 스크립트가 v' + (state.sheet.version || '?') + '입니다 — v1.8.0 코드로 다시 배포해야 개인정보를 암호화해 저장할 수 있습니다. (☁️ 설정 안내) 이 기기에는 저장했습니다.';
  }

  /* ---------------- 저장소 ---------------- */
  const store = {
    loadSettings() {
      try {
        const raw = localStorage.getItem(LS_SETTINGS);
        if (raw) Object.assign(state.settings, JSON.parse(raw));
      } catch (e) { /* ignore */ }
      // v1.5 이전 설정에 웹앱 URL이 있으면 그대로 이어받는다
      if (!state.settings.sheetUrl && state.settings.appsUrl) state.settings.sheetUrl = state.settings.appsUrl;
      if (typeof state.settings.sheetAuto !== 'boolean') state.settings.sheetAuto = true;
      if (!String(state.settings.pdfPw || '').trim()) state.settings.pdfPw = DEFAULT_PDF_PW;
      if (typeof state.settings.driveAuto !== 'boolean') state.settings.driveAuto = true;
    },
    saveSettings() {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
    },
    loadCustomers() {
      try {
        const raw = localStorage.getItem(LS_CUSTOMERS);
        state.customers = raw ? JSON.parse(raw) : [];
      } catch (e) { state.customers = []; }
    },
    saveCustomers() {
      localStorage.setItem(LS_CUSTOMERS, JSON.stringify(state.customers));
    },
    loadClaims() {
      try {
        const raw = localStorage.getItem(LS_CLAIMS);
        state.claimLog = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(state.claimLog)) state.claimLog = [];
        // v1.9.0 이전 기록은 상태가 '발행완료'라서 4단계 상태로 맞춰 읽는다
        state.claimLog.forEach((c) => { if (c) c.status = normStatus(c.status); });
      } catch (e) { state.claimLog = []; }
    },
    saveClaims() {
      try { localStorage.setItem(LS_CLAIMS, JSON.stringify(state.claimLog.slice(0, 800))); } catch (e) { /* 용량 초과 무시 */ }
    },
    loadContractors() {
      try {
        const raw = localStorage.getItem(LS_CONTRACTORS);
        const obj = raw ? JSON.parse(raw) : {};
        state.contractorMap = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { state.contractorMap = {}; }
    },
    saveContractors() {
      try { localStorage.setItem(LS_CONTRACTORS, JSON.stringify(state.contractorMap)); } catch (e) { /* 무시 */ }
    },
    loadHistHidden() {
      try {
        const raw = localStorage.getItem(LS_HIST_HIDDEN);
        const arr = raw ? JSON.parse(raw) : [];
        state.histHidden = Array.isArray(arr) ? arr.filter((v) => typeof v === 'string') : [];
      } catch (e) { state.histHidden = []; }
    },
    saveHistHidden() {
      try { localStorage.setItem(LS_HIST_HIDDEN, JSON.stringify(state.histHidden.slice(0, 800))); } catch (e) { /* 무시 */ }
    },
    nextId() {
      return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }
  };

  function seedSamples() {
    if (state.settings.canary) return;
    // 최초 실행: 체험용 가상 고객 2명 + 기본 마스터 비밀번호 1234
    state.settings.canary = crypt.enc(CANARY_TEXT, DEFAULT_MASTER);
    store.saveSettings();
    const mk = (o) => Object.assign({ id: store.nextId(), updatedAt: new Date().toISOString() }, o);
    state.customers = [
      mk({
        name: '김민수', sample: true,
        rrnEnc: crypt.enc('8001011234567', DEFAULT_MASTER),
        phone: '010-2879-5523',
        address: '성남시 분당구 서현로 100, 101동 1203호',
        email: 'jinkyu@example.com',
        company: '프라임에셋', dept: '감일지점', job: '보험설계',
        bank: '국민은행', account: '012-3456-7891011', holder: '김민수'
      }),
      mk({
        name: '이서연', sample: true,
        rrnEnc: crypt.enc('9103152456789', DEFAULT_MASTER),
        phone: '010-3312-7788',
        address: '하남시 감일백제로180번길 16, 3층',
        email: 'seoyeon.lee@example.com',
        company: '프라임에셋', dept: '고객상담팀', job: '상담',
        bank: '신한은행', account: '110-234-567890', holder: '이서연'
      })
    ];
    store.saveCustomers();
  }

  /* ---------------- Apps Script (구글 시트) 클라이언트 ---------------- */
  const api = {
    url() { return (state.settings.sheetUrl || '').trim(); },
    enabled() { return !!this.url(); },
    // 피클 미니앱에서는 외부 호스트 fetch가 막혀 있어 app.py의 api/sheet 중계를 거친다.
    isMiniApp() {
      return !!(typeof window !== 'undefined' && window.initialData && window.initialData.miniApp);
    },
    // 미니앱 → app.py(/api/sheet) → Apps Script 웹앱 순서로 중계한다.
    async bridge(method, payload) {
      let res;
      try {
        res = await fetch('api/sheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: method, url: this.url(), payload: payload || {} })
        });
      } catch (e) {
        throw new Error('시트 중계에 연결하지 못했습니다.');
      }
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!data) throw new Error('시트 중계 응답을 읽지 못했습니다. (HTTP ' + res.status + ')');
      return data;
    },
    jsonp(params) {
      // 미니앱: <script> 주입(JSONP)도 막히므로 GET 계열도 중계로 처리한다
      if (this.isMiniApp()) {
        const act = (params && params.action) || 'ping';
        const payload = Object.assign({}, params || {});
        delete payload.action;
        return this.bridge(act, payload);
      }
      return new Promise((resolve, reject) => {
        const cb = 'cmcb_' + Math.random().toString(36).slice(2);
        const qs = Object.keys(params).map((k) => k + '=' + encodeURIComponent(params[k])).join('&');
        const url = this.url() + (this.url().indexOf('?') >= 0 ? '&' : '?') + qs + '&callback=' + cb;
        const s = document.createElement('script');
        const timer = setTimeout(() => { cleanup(); reject(new Error('시간 초과')); }, 15000);
        function cleanup() {
          clearTimeout(timer);
          if (s.parentNode) s.parentNode.removeChild(s);
          try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        }
        window[cb] = (data) => { cleanup(); resolve(data); };
        s.onerror = () => { cleanup(); reject(new Error('연결 실패')); };
        s.src = url;
        document.body.appendChild(s);
      });
    },
    async post(payload) {
      if (this.isMiniApp()) return this.bridge('post', payload);
      // Content-Type: text/plain → CORS 프리플라이트 없이 Apps Script로 전송
      const res = await fetch(this.url(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow'
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    },
    async ping() { return this.jsonp({ action: 'ping' }); },
    async customers() { return this.jsonp({ action: 'customers' }); },
    async history(limit) { return this.jsonp({ action: 'history', limit: limit || 50 }); },
    /* 청구 대기 · 진행 상황 (v1.15.0 — Apps Script v1.11.0)
       · pending        : 청구대기 탭 전체(상태 포함) — GET(JSONP)
       · updatePending  : 한 건의 상태(ready/filed/reviewing/paid) 변경 — POST */
    async pending() { return this.jsonp({ action: 'pending' }); },
    async updatePending(id, state, row) {
      return this.post({ action: 'updatePending', id: id, state: state, row: row || 0 });
    },
    /* 청구 대기 직접 등록·수정·삭제 (v1.16.0 — Apps Script v1.12.0)
       · addPending    : item 한 건을 시트에 추가
       · editPending   : id(없으면 row + name) 로 찾아 내용 갈아 끼우기
       · deletePending : 그 행 삭제 (row 만 알 때는 name 이 같아야 지운다) */
    async addPending(item) { return this.post({ action: 'addPending', item: item }); },
    async editPending(b) {
      return this.post({
        action: 'editPending', id: b.id || '', row: b.row || 0, name: b.name || '',
        reason: b.reason || '', insurers: (b.insurers || []).join(', '),
        memo: b.memo || '', due: b.due || ''
      });
    },
    async deletePending(id, row, name) {
      return this.post({ action: 'deletePending', id: id || '', row: row || 0, name: name || '' });
    },
    // 드라이브 보관함 저장 (v1.13.0) — 잠금 PDF(base64)를 Apps Script 로 보내 ‘보험금 청구’ 폴더에 저장
    async savePdf(b) {
      return this.post({
        action: 'savePdf',
        name: b.name, base64: b.base64, mimeType: b.mimeType || 'application/pdf',
        folder: b.folder || DRIVE_FOLDER, overwrite: b.overwrite !== false,
        customer: b.customer || '', insurer: b.insurer || '', locked: !!b.locked
      });
    },
    /* 📱 모바일 발송 대기 (v1.14.0) — Apps Script v1.10.0
       · saveMobile : 평문 PDF 를 「보험금 청구/_모바일발송대기」에 올리고 대기 목록에 기록
       · mobilePending : 대기 목록(메타데이터) — GET(JSONP), 미니앱은 중계
       · mobilePdf : 평문 PDF 를 base64 로 받기 (POST — 본문이 큼)
       · deleteMobilePending : 임시 PDF 휴지통 + 목록 행 삭제 */
    async saveMobile(b) {
      return this.post({
        action: 'saveMobile',
        name: b.name, base64: b.base64, mimeType: b.mimeType || 'application/pdf',
        customer: b.customer || '', insurer: b.insurer || '',
        fax: b.fax || '', accidentDate: b.accidentDate || '',
        folder: DRIVE_FOLDER + '/' + MOBILE_FOLDER
      });
    },
    async mobilePending() { return this.jsonp({ action: 'mobilePending' }); },
    async mobilePdf(id) { return this.post({ action: 'mobilePdf', id: id }); },
    async deleteMobilePending(id) { return this.post({ action: 'deleteMobilePending', id: id }); },
    // POST가 막히는 환경을 위한 GET 저장 경로 (v1.12.0 — 값은 마스킹 + 암호문, 원문 없음)
    async saveClaimGet(b) {
      return this.jsonp({
        action: 'saveClaim', name: b.name, rrn: b.rrn, phone: b.phone,
        address: b.address, job: b.job, bank: b.bank, account: b.account,
        familyHead: b.familyHead || '', row: b.row || 0,
        memo: b.memo, insurers: (b.insurers || []).join(','), treatType: b.treatType,
        accidentDate: b.accidentDate, hospital: b.hospital, diagnosis: b.diagnosis,
        status: b.status, statusMemo: b.statusMemo,
        encPayload: b.encPayload || '', keyHash: b.keyHash || ''
      });
    },
    // 기존 평문 행 일괄 암호화 (v1.12.0) — 앱이 만든 마스킹 값·암호문·해시를 시트에 덮어쓴다
    // 같은 엔드포인트를 평문 복원(v1.12.5)·진행상태 갱신(v1.12.7)에도 쓴다 — values 에 넣은 열만 덮어쓴다
    async encryptAll(b) {
      return this.post({
        action: 'encryptAll',
        customers: (b && b.customers) || [],
        history: (b && b.history) || []
      });
    }
  };

  /* ---------------- 구글 시트 연동 ---------------- */
  function sheetConnected() { return !!(state.settings.sheetUrl || '').trim(); }
  function sheetUrlOk(u) { return /^https:\/\/script\.google\.com\//.test(String(u || '')); }

  /* 시트 행 → 앱 고객. 암호화데이터가 있으면 잠금 해제 상태에서만 원문을 복원한다.
     잠금 상태면 마스킹 값만 보이고 locked=true 로 표시된다. */
  function normSheetCustomer(raw) {
    const c = raw || {};
    const enc = String(c.enc || '').trim();
    const out = {
      id: enc ? ('s:' + (c.row || '') + ':' + (c.name || '')) : undefined,
      name: String(c.name || '').trim(),
      rrn: digitsOnly(c.rrn || c.rrnText || ''),
      phone: String(c.phone || '').trim(),
      familyHead: String(c.familyHead || '').trim(),
      address: String(c.address || '').trim(),
      job: String(c.job || '').trim(),
      bank: String(c.bank || '').trim(),
      account: String(c.account || '').trim(),
      memo: String(c.memo || '').trim(),
      enc: enc,
      hash: String(c.hash || '').trim(),
      row: Number(c.row) || 0,
      locked: !!enc,
      plain: sheetRowIsPlain(c),
      updatedAt: String(c.updatedAt || '')
    };
    // 잠금 상태에서는 '🔒 암호화됨' 표시를 값처럼 보여주지 않는다
    if (enc && !state.master) {
      ['phone', 'address', 'job', 'bank', 'account', 'memo'].forEach((k) => {
        if (isMaskText(out[k])) out[k] = '';
      });
    }
    hydrateSheetCustomer(out);
    return out;
  }

  /* 암호문을 풀어 원문 칸을 채운다 (마스터 비밀번호가 메모리에 있을 때만) */
  function hydrateSheetCustomer(sc) {
    if (!sc || !sc.enc || !state.master) return sc;
    if (sc._plain) return sc;
    const p = decSheetData(sc.enc);
    if (!p) return sc;
    sc._plain = p;
    if (p.rrn) sc.rrn = digitsOnly(p.rrn);
    ['phone', 'address', 'job', 'bank', 'account', 'memo'].forEach((k) => {
      if (p[k] !== undefined && p[k] !== null) sc[k] = String(p[k]);
    });
    sc.locked = false;
    return sc;
  }

  /* 이 고객과 같은 사람의 시트 행 번호 — 이름 + 주민번호(또는 전화번호)가 같을 때
     (잠금 해제 상태에서만 복호화된 값으로 비교되므로, 다를 때는 0) */
  function sheetRowForCustomer(name, rrn, phone) {
    const nk = nameKey(name || '');
    const rd = digitsOnly(rrn || '');
    const pd = digitsOnly(phone || '');
    if (!nk) return 0;
    const hit = (state.sheet.customers || []).find((sc) => {
      if (nameKey(sc.name) !== nk) return false;
      const sr = digitsOnly(sc.rrn || '');
      if (rd && sr) return rd === sr;
      const sp = digitsOnly(sc.phone || '');
      return !!(pd && sp && pd === sp);
    });
    return (hit && hit.row) || 0;
  }

  /* 시트 청구이력 1행 → 앱 표시용
     보험사·치료구분·사고일·병원명·진단명·메모·진행상태·진행메모는 암호문에서 복원한다. */
  const HIST_SECRET_FIELDS = ['insurer', 'treatType', 'accidentDate', 'hospital', 'diagnosis', 'memo',
    'status', 'statusMemo'];
  function normSheetHistory(raw) {
    const h = Object.assign({}, raw || {});
    h.enc = String(h.enc || '').trim();
    h.row = Number(h.row) || 0;
    h.locked = !!h.enc;
    if (h.enc && state.master) {
      const p = decSheetData(h.enc);
      if (p) {
        if (p.rrn) h.rrn = digitsOnly(p.rrn);
        HIST_SECRET_FIELDS.forEach((k) => {
          if (p[k] !== undefined && p[k] !== null && String(p[k]).trim() !== '') h[k] = String(p[k]);
        });
        h.locked = false;
      }
    }
    // 못 푼 행은 '🔒 암호화됨' 을 값처럼 보여주지 않는다
    if (h.locked) {
      HIST_SECRET_FIELDS.forEach((k) => { if (isMaskText(h[k])) h[k] = ''; });
      if (isMaskText(h.rrn)) h.rrn = '';
    }
    // 사고일·접수일자는 어떤 모양으로 와도 'YYYY-MM-DD' 로 (v1.12.8 — 영문 요일·표준시 제거)
    h.accidentDate = normDateKeep(h.accidentDate);
    h.date = normDateKeep(h.date);
    return h;
  }

  /* 잠금을 풀면 이미 받아 둔 시트 목록도 그 자리에서 복호화한다 */
  function hydrateSheetCache() {
    if (!state.master) return;
    (state.sheet.customers || []).forEach(hydrateSheetCustomer);
    state.sheet.history = (state.sheet.history || []).map(normSheetHistory);
  }

  async function fetchSheetCustomers() {
    if (!sheetConnected()) throw new Error('시트가 연결되지 않았습니다.');
    state.sheet.loading = true;
    try {
      const res = await api.customers();
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
      state.sheet.customers = (res.customers || []).map(normSheetCustomer).filter((c) => c.name);
      state.sheet.loadedAt = new Date().toISOString();
      state.sheet.online = true;
      updateSheetStatus();
      return state.sheet.customers;
    } finally {
      state.sheet.loading = false;
    }
  }

  /* 2단계를 열면 시트 고객을 조용히 한 번 불러온다 (v1.10.2).
     한 번 불러왔거나 실패하면 다시 시도하지 않고, 실패해도 이 기기 목록은 그대로 둔다. */
  function ensureSheetCustomersLoaded() {
    if (!sheetConnected() || state.sheet.loadedAt || state.sheet.autoTried) return;
    state.sheet.autoTried = true;
    fetchSheetCustomers()
      .catch(() => { /* 연결 오류는 조용히 넘긴다 — ☁️ 시트 고객에서 다시 시도 가능 */ })
      .then(() => {
        if (state.step === 2) renderCustomers();
      });
    // '불러오는 중' 안내가 바로 보이도록 한 번 다시 그린다
    if (state.step === 2) renderCustomers();
  }

  function updateSheetStatus() {
    const on = sheetConnected();
    const btn = $('#btnSheet');
    if (btn) {
      btn.classList.toggle('on', on);
      btn.title = on ? '구글 시트 연결됨' : '구글 시트 연동';
    }
    const st = $('#shStatus');
    if (st) {
      if (!on) st.textContent = '아직 연결하지 않았습니다. 아래 순서대로 딱 한 번만 설정하면 됩니다.';
      else if (state.sheet.online === false) st.textContent = '연결 정보는 있지만 응답이 없습니다. 연결 테스트로 확인하세요.';
      else st.textContent = '☁️ 연결됨 · 고객 불러오기와 청구이력 자동 저장을 사용할 수 있습니다.';
    }
    const setSt = $('#setSheetStatus');
    if (setSt) setSt.textContent = on
      ? '연결됨 · 발행할 때마다 고객정보·청구이력이 자동 기록됩니다.'
      : '연결되지 않았습니다 · 고객 불러오기와 청구이력 자동 저장';
    const note = $('#sheetSaveNote');
    if (note && !on) note.textContent = '☁️ 구글 시트를 연결하면 발행할 때마다 고객정보·청구이력이 자동으로 쌓입니다.';
    /* 화면 탭(청구 대기 / 새 청구서)도 연결 상태를 따라간다 (v1.17.0) */
    const tabs = $('#viewTabs');
    if (tabs) tabs.classList.toggle('hidden', !on);
    if (!on && state.view === 'queue') { state.view = 'claim'; document.body.classList.remove('view-queue'); }
  }

  function openSheetModal() {
    $('#shUrl').value = state.settings.sheetUrl || '';
    $('#shTestNote').textContent = '';
    updateSheetStatus();
    renderSheetPanel();
    $('#sheetModal').classList.remove('hidden');
  }
  function closeSheetModal() { $('#sheetModal').classList.add('hidden'); }

  async function testSheetConnection(silent) {
    const url = ($('#shUrl').value || '').trim();
    if (!url) { toast('웹앱 URL을 먼저 입력하세요.'); return false; }
    if (!sheetUrlOk(url)) { toast('Apps Script 웹앱 URL 형식이 아닙니다.'); return false; }
    const prev = state.settings.sheetUrl;
    state.settings.sheetUrl = url;
    const note = $('#shTestNote');
    if (note) note.textContent = '연결 확인 중…';
    try {
      const res = await api.ping();
      if (!res || !res.ok) throw new Error((res && res.error) || '응답 오류');
      const okApp = res.app === 'claimmate-sheet';
      store.saveSettings();
      state.sheet.online = true;
      state.sheet.version = String(res.version || '');
      const oldVersion = sheetVersionTooOld();
      if (note) note.textContent = (okApp && !oldVersion ? '✅ 연결됨' : '⚠️ 연결은 됐지만 예전 스크립트입니다') +
        ' · 시트: ' + (res.sheet || '?') + ' · v' + (res.version || '?') +
        (oldVersion ? ' — v1.8.0 코드로 다시 배포해야 암호화 저장이 됩니다' : '');
      updateSheetStatus();
      if (!silent) toast(okApp ? '구글 시트에 연결했습니다.' : '연결은 됐지만 새 스크립트가 아닙니다. 새 코드로 다시 배포하세요.', 3600);
      return true;
    } catch (e) {
      state.settings.sheetUrl = prev;
      state.sheet.online = false;
      if (note) note.textContent = '⚠️ 연결 실패 · ' + (e.message || e) +
        ' (배포 액세스가 "모든 사용자"인지 확인하세요)';
      updateSheetStatus();
      if (!silent) toast('연결 실패 · URL과 배포 설정을 확인하세요.', 3200);
      return false;
    }
  }

  async function saveSheetUrl() {
    const url = ($('#shUrl').value || '').trim();
    if (!url) { toast('웹앱 URL을 입력하세요.'); return; }
    if (!sheetUrlOk(url)) { toast('Apps Script 웹앱 URL 형식이 아닙니다.'); return; }
    const ok = await testSheetConnection(true);
    if (!ok) return;
    store.saveSettings();
    toast('저장했습니다. 시트에서 고객을 불러옵니다…');
    try { await fetchSheetCustomers(); renderSheetPanel(); toast('고객 ' + state.sheet.customers.length + '명을 확인했습니다.'); }
    catch (e) { toast('저장됐지만 고객 목록을 못 읽었습니다: ' + (e.message || e), 3200); }
    loadQueue(true);   // 청구 대기 목록도 새로 받아 둔다 (v1.15.0)
  }

  /* ---------------- 기존 시트 평문 일괄 암호화 (v1.12.0 → v1.12.9 기준으로 확대) --------------
     시트에 쌓인 행을 모두 읽어 '이름·날짜(사고일 포함) 말고 전부 암호화' 기준으로 다시 만든다.
     · 아직 평문인 행 — 시트 칸의 원문을 암호문에 담고 모든 칸을 가린다(사고일은 숫자로 남긴다)
     · 이미 암호화된 행(v1.12.6 이하 기준) — 보험사·치료구분·사고일·진행상태·진행메모까지 암호문에 더한다
     · v1.12.7~1.12.8 에서 사고일을 🔒 로 가려 둔 행 — 암호문의 날짜를 시트 칸에 숫자로 되돌려 놓는다
     복호화 키(마스터 비밀번호)가 메모리에 있어야만 할 수 있다. */
  async function migrateSheetEncrypt() {
    const note = $('#shMigrateNote');
    if (!sheetConnected()) { toast('☁️ 시트를 먼저 연결하세요.'); return; }
    if (!isUnlocked()) {
      toast('일괄 암호화는 잠금 해제가 필요합니다.', 2600);
      ensureUnlocked(() => migrateSheetEncrypt());
      return;
    }
    if (!(await ensureSheetVersion())) {
      if (note) note.textContent = '⚠️ ' + sheetOldScriptMsg();
      toast('시트 스크립트를 v1.8.0으로 다시 배포해야 합니다.', 4200);
      return;
    }
    if (note) note.textContent = '시트를 읽는 중…';
    let cres;
    let hres;
    try {
      cres = await api.customers();
      if (!cres || !cres.ok) throw new Error((cres && cres.error) || '고객 목록을 읽지 못했습니다.');
      hres = await api.history(5000);
      if (!hres || !hres.ok) throw new Error((hres && hres.error) || '청구이력을 읽지 못했습니다.');
    } catch (e) {
      if (note) note.textContent = '⚠️ ' + (e.message || e);
      toast('시트를 읽지 못했습니다: ' + (e.message || e), 3600);
      return;
    }

    const custRows = [];
    let otherKeyC = 0;
    (cres.customers || []).forEach((c) => {
      if (!sheetRowIsPlain(c)) {
        if (String(c.enc || '').trim() && !decSheetData(c.enc)) otherKeyC++;
        return;
      }
      const e = customerEncryptionOf(c);
      if (!e.enc) return;
      custRows.push({ row: c.row, values: e.values, enc: e.enc, hash: e.hash });
    });
    const histRows = [];
    let otherKeyH = 0;
    (hres.history || []).forEach((h) => {
      if (!historyRowIsPlain(h)) {
        if (String(h.enc || '').trim() && !decSheetData(h.enc)) otherKeyH++;
        return;
      }
      const e = historyEncryptionOf(h);
      if (!e.enc) return;
      histRows.push({ row: h.row, values: e.values, enc: e.enc });
    });

    const total = custRows.length + histRows.length;
    const otherKey = otherKeyC + otherKeyH;
    const otherKeyLine = otherKey
      ? '\n· 암호키가 달라 그대로 둘 행: 고객정보 ' + otherKeyC + '명 · 청구이력 ' + otherKeyH + '건'
      : '';
    if (!total) {
      if (note) {
        note.textContent = '✅ 시트에 평문으로 남은 개인정보가 없습니다 — 이미 모두 암호화되어 있습니다.' +
          (otherKey ? ' (암호키가 달라 그대로 둔 ' + otherKey + '건은 제외)' : '');
      }
      toast('암호화할 평문 행이 없습니다.', 2600);
      return;
    }
    if (note) note.textContent = '암호화할 고객 ' + custRows.length + '명 · 청구이력 ' + histRows.length + '건을 찾았습니다.';
    const ok = await askConfirm(
      '시트에서 이름·날짜 말고 나머지를 모두 가릴 행을 찾았습니다.\n\n' +
      '· 고객정보 ' + custRows.length + '명\n· 청구이력 ' + histRows.length + '건' + otherKeyLine + '\n\n' +
      '주민번호·전화번호·주소·직업·은행명·계좌번호·메모·보험사·치료구분·병원명·진단명·진행상태·진행메모를\n' +
      '🔒 표시 + AES-256 암호문으로 바꿔 덮어씁니다.\n' +
      '사고일은 시트에 2026-12-07 같은 숫자(YYYY-MM-DD)로 남습니다.\n' +
      '되돌릴 수 없으니 필요하면 시트 사본을 먼저 만들어 두세요.',
      { title: '기존 시트 평문 일괄 암호화', okText: '암호화', danger: true });
    if (!ok) {
      if (note) note.textContent = '취소했습니다. 시트는 그대로입니다.';
      return;
    }

    let doneC = 0;
    let doneH = 0;
    const step = 200;
    try {
      for (let i = 0; i < custRows.length; i += step) {
        if (note) note.textContent = '고객정보 암호화 중… ' + Math.min(i + step, custRows.length) + ' / ' + custRows.length;
        const res = await api.encryptAll({ customers: custRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        doneC += (res.counts && res.counts.customers) || 0;
      }
      for (let i = 0; i < histRows.length; i += step) {
        if (note) note.textContent = '청구이력 암호화 중… ' + Math.min(i + step, histRows.length) + ' / ' + histRows.length;
        const res = await api.encryptAll({ history: histRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        doneH += (res.counts && res.counts.history) || 0;
      }
    } catch (e) {
      if (note) note.textContent = '⚠️ ' + (e.message || e) + ' — 고객 ' + doneC + '명 · 이력 ' + doneH + '건까지 처리했습니다.';
      toast('일부만 암호화했습니다: ' + (e.message || e), 4000);
      await refreshAfterMigrate();
      return;
    }
    if (note) note.textContent = '✅ 고객정보 ' + doneC + '명 · 청구이력 ' + doneH + '건을 암호화했습니다. 이제 시트에는 이름·날짜와 암호문만 남습니다.';
    toast('시트 암호화 완료 — 고객 ' + doneC + '명 · 이력 ' + doneH + '건', 3600);
    await refreshAfterMigrate();
  }

  /* ---------------- 기존 시트 평문 복원 · 일괄 복호화 (v1.12.5) --------------
     v1.12.0 이후 시트에 쌓인 행(마스킹 표시값 + 암호화데이터)을 지금 마스터 비밀번호로 풀어
     평문 원문으로 되돌린다. 암호키가 다르거나 손상된 행은 건드리지 않고 건너뛴다.
     · Apps Script 재배포 없이 v1.8.0 의 encryptAll 로 처리한다:
       스크립트(writeEncRows_)는 values 로 받은 머리글 열을 그대로 덮어쓰고, enc 가 빈 값일 때만
       '암호화데이터' 열을 건드리지 않는다. 그래서 '암호화데이터'·'식별해시'를 빈 값으로 values 에
       함께 넣으면 그 두 열이 비워진다 (enc 는 보내지 않는다). */
  async function decryptSheetPlain() {
    const note = $('#shDecryptNote');
    if (!sheetConnected()) { toast('☁️ 시트를 먼저 연결하세요.'); return; }
    if (!isUnlocked()) {
      toast('일괄 복호화는 잠금 해제가 필요합니다.', 2600);
      ensureUnlocked(() => decryptSheetPlain());
      return;
    }
    if (note) note.textContent = '시트를 읽는 중…';
    let cres;
    let hres;
    try {
      cres = await api.customers();
      if (!cres || !cres.ok) throw new Error((cres && cres.error) || '고객 목록을 읽지 못했습니다.');
      hres = await api.history(5000);
      if (!hres || !hres.ok) throw new Error((hres && hres.error) || '청구이력을 읽지 못했습니다.');
    } catch (e) {
      if (note) note.textContent = '⚠️ ' + (e.message || e);
      toast('시트를 읽지 못했습니다: ' + (e.message || e), 3600);
      return;
    }

    const custRows = [];
    const histRows = [];
    let failC = 0;
    let failH = 0;
    (cres.customers || []).forEach((c) => {
      if (!String(c.enc || '').trim()) return;          // 암호문이 없는 행(이미 평문)은 그대로 둔다
      const e = customerEncryptionOf(c);
      if (!e.decrypted) { failC++; return; }            // 다른 키·손상된 암호문 — 건드리지 않는다
      const p = e.plain;
      custRows.push({
        row: c.row,
        values: {
          '주민등록번호': p.rrn ? prettyRrn(p.rrn) : '', '전화번호': p.phone, '주소': p.address,
          '직업': p.job, '은행명': p.bank, '계좌번호': p.account, '메모': p.memo,
          '암호화데이터': '', '식별해시': ''
        }
      });
    });
    (hres.history || []).forEach((h) => {
      if (!String(h.enc || '').trim()) return;
      const e = historyEncryptionOf(h);
      if (!e.decrypted) { failH++; return; }
      const p = e.plain;
      histRows.push({
        row: h.row,
        values: {
          '주민등록번호': p.rrn ? prettyRrn(p.rrn) : '',
          '보험사': p.insurer, '치료구분': p.treatType, '사고일': p.accidentDate,
          '병원명': p.hospital, '진단명': p.diagnosis, '메모': p.memo,
          '진행상태': p.status, '진행메모': p.statusMemo,
          '암호화데이터': ''
        }
      });
    });

    const total = custRows.length + histRows.length;
    const fails = failC + failH;
    const failLine = fails
      ? '\n· 암호키가 달라 그대로 둘 행: 고객정보 ' + failC + '명 · 청구이력 ' + failH + '건'
      : '';
    if (!total) {
      if (note) {
        note.textContent = fails
          ? '✅ 지금 비밀번호로 풀 수 있는 암호문이 없습니다 — 암호키가 다른 ' + fails + '건은 그대로 두었습니다.'
          : '✅ 시트에 암호문이 남아 있지 않습니다 — 이미 모두 평문입니다.';
      }
      toast(fails ? '복호화할 수 있는 행이 없습니다.' : '복원할 암호문이 없습니다.', 3000);
      return;
    }
    if (note) note.textContent = '암호화된 고객 ' + custRows.length + '명 · 청구이력 ' + histRows.length + '건을 찾았습니다.';
    const ok = await askConfirm(
      '시트에 암호화되어 저장된 행을 평문으로 되돌립니다.\n\n' +
      '· 복원할 고객정보 ' + custRows.length + '명\n· 복원할 청구이력 ' + histRows.length + '건' + failLine + '\n\n' +
      '주민번호·전화번호·주소·계좌번호·직업·메모·보험사·치료구분·사고일·병원명·진단명·진행상태·진행메모가 시트에 평문으로 보이게 됩니다.\n' +
      '되돌리려면 「🔒 기존 시트 평문 일괄 암호화」를 다시 누르면 됩니다.',
      { title: '기존 시트 평문 복원 (일괄 복호화)', okText: '복원', danger: true });
    if (!ok) {
      if (note) note.textContent = '취소했습니다. 시트는 그대로입니다.';
      return;
    }

    let doneC = 0;
    let doneH = 0;
    const step = 200;
    try {
      for (let i = 0; i < custRows.length; i += step) {
        if (note) note.textContent = '고객정보 복원 중… ' + Math.min(i + step, custRows.length) + ' / ' + custRows.length;
        const res = await api.encryptAll({ customers: custRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        doneC += (res.counts && res.counts.customers) || 0;
      }
      for (let i = 0; i < histRows.length; i += step) {
        if (note) note.textContent = '청구이력 복원 중… ' + Math.min(i + step, histRows.length) + ' / ' + histRows.length;
        const res = await api.encryptAll({ history: histRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        doneH += (res.counts && res.counts.history) || 0;
      }
    } catch (e) {
      if (note) note.textContent = '⚠️ ' + (e.message || e) + ' — 고객 ' + doneC + '명 · 이력 ' + doneH + '건까지 복원했습니다.';
      toast('일부만 복원했습니다: ' + (e.message || e), 4000);
      await refreshAfterMigrate();
      return;
    }
    if (note) {
      note.textContent = '✅ 고객정보 ' + doneC + '명 · 청구이력 ' + doneH + '건을 평문으로 복원했습니다.' +
        (fails ? ' (암호키가 달라 ' + fails + '건은 그대로 두었습니다)' : '') +
        ' 이제 시트에서 원문이 그대로 보입니다.';
    }
    toast('평문 복원 완료 — 복원 ' + (doneC + doneH) + '건' + (fails ? ' · 실패 ' + fails + '건' : ''), 4000);
    await refreshAfterMigrate();
  }

  async function refreshAfterMigrate() {
    state.sheet.loadedAt = '';
    state.sheet.historyAt = 0;
    try { await fetchSheetCustomers(); } catch (e) { /* 무시 */ }
    renderSheetPanel();
    renderImportList();
  }

  async function disconnectSheet() {
    if (!sheetConnected()) { toast('이미 연결되어 있지 않습니다.'); return; }
    const ok = await askConfirm('구글 시트 연결을 해제할까요?\n시트에 저장된 데이터는 그대로 남습니다.', {
      title: '구글 시트 연결 해제', okText: '연결 해제', danger: true
    });
    if (!ok) return;
    state.settings.sheetUrl = '';
    store.saveSettings();
    state.sheet = { customers: [], history: [], view: 'customers', loadedAt: '', online: null, historyAt: 0,
      version: '', loading: false, autoTried: false };
    $('#shUrl').value = '';
    $('#shTestNote').textContent = '';
    updateSheetStatus();
    renderSheetPanel();
    toast('연결을 해제했습니다.');
  }

  async function loadSheetIntoModal(kind) {
    if (!sheetConnected()) {
      toast('먼저 웹앱 URL을 저장하세요.');
      const g = $('#sheetGuide');
      if (g) g.open = true;
      return;
    }
    const box = $('#shList');
    box.innerHTML = '<div class="empty-state">불러오는 중…</div>';
    $('#shCount').textContent = '';
    try {
      if (kind === 'history') {
        const res = await api.history(30);
        if (!res || !res.ok) throw new Error((res && res.error) || '응답 오류');
        state.sheet.history = (res.history || []).map(normSheetHistory);
        state.sheet.historyAt = Date.now();
        state.sheet.view = 'history';
      } else {
        await fetchSheetCustomers();
        state.sheet.view = 'customers';
      }
      renderSheetPanel();
    } catch (e) {
      box.innerHTML = '<div class="empty-state">불러오지 못했습니다.<br>' + esc(e.message || '') + '</div>';
    }
  }

  /* 시트 행이 암호문인데 아직 못 풀었을 때의 배지 */
  function sheetLockBadge(sc) {
    if (!sc || !sc.locked) return '';
    return '<span class="imp-badge warn">' + (isUnlocked() ? '암호 해제 실패' : '잠금 해제 필요') + '</span>';
  }

  /* 시트 표시값 — '🔒 암호화됨' 자리만 걸러 낸다 */
  function sheetShown(v) {
    const s = String(v == null ? '' : v).trim();
    return (s === MASK_TEXT || s.indexOf(MASK_TEXT) >= 0) ? '' : s;
  }

  function renderSheetPanel() {
    const box = $('#shList');
    const count = $('#shCount');
    if (!box) return;
    box.innerHTML = '';
    if (!sheetConnected()) {
      if (count) count.textContent = '';
      box.innerHTML = '<div class="empty-state">연결하면 이곳에서 고객 목록과 최근 청구이력을 볼 수 있습니다.</div>';
      return;
    }
    if (state.sheet.view === 'history') {
      const list = state.sheet.history || [];
      if (count) count.textContent = '최근 청구이력 ' + list.length + '건';
      if (!list.length) { box.innerHTML = '<div class="empty-state">아직 청구이력이 없습니다.</div>'; return; }
      list.forEach((h) => {
        const ins = sheetShown(h.insurer);
        const tt = sheetShown(h.treatType);
        const ad = normDateKeep(sheetShown(h.accidentDate));
        const st = sheetShown(h.status);
        const sm = sheetShown(h.statusMemo);
        const hiddenNote = h.locked ? ' · 잠금을 풀면 보험사·진단명·진행상태가 보입니다' : '';
        const item = document.createElement('div');
        item.className = 'hist-item';
        item.innerHTML =
          '<div class="hist-top"><strong>' + esc(normDateKeep(h.date) || '—') + '</strong>' +
            '<span class="hist-ins">' + esc(ins || '보험사 미상') + '</span>' +
            (h.enc ? '<span class="hist-badge enc" title="개인정보가 암호화되어 저장됩니다">🔒</span>' : '') +
            (st ? '<span class="cust-st ' + statusClass(st) + '">' + esc(normStatus(st)) + '</span>' : '') +
            (tt ? '<span class="hist-badge">' + esc(tt) + '</span>' : '') + '</div>' +
          '<div class="hist-diag">' + esc(h.name || '고객 미상') + (sheetShown(h.diagnosis) ? ' · ' + esc(sheetShown(h.diagnosis)) : '') + '</div>' +
          '<div class="hist-meta">사고일 ' + esc(ad || '—') +
            (sheetShown(h.hospital) ? ' · ' + esc(sheetShown(h.hospital)) : '') +
            (h.savedAt ? ' · ' + esc(h.savedAt) : '') +
            (sm ? '<br>💬 ' + esc(sm) : '') + hiddenNote + '</div>';
        box.appendChild(item);
      });
      return;
    }
    const list = state.sheet.customers || [];
    if (count) count.textContent = '고객정보 ' + list.length + '명 · 이름을 누르면 2단계 고객으로 불러옵니다.';
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">시트 고객정보 탭이 비어 있습니다.<br>청구서를 발행하면 자동으로 채워집니다.</div>';
      return;
    }
    list.slice(0, 60).forEach((sc) => {
      const item = document.createElement('button');
      item.className = 'imp-item';
      item.innerHTML =
        '<div class="imp-body"><div class="imp-name">' + esc(sc.name) +
          (sc.enc ? '<span class="imp-badge">🔒 암호화</span>' : '') +
          sheetLockBadge(sc) + '</div>' +
        '<div class="imp-meta">' + esc([sc.phone, sc.bank, sc.address].filter(Boolean).join(' · ') || '—') + '</div></div>' +
        '<span class="imp-go">불러오기 ›</span>';
      item.addEventListener('click', () => { closeSheetModal(); chooseSheetCustomer(sc); });
      box.appendChild(item);
    });
  }

  /* ---------------- 시트/기기 고객 불러오기 ---------------- */
  let impMode = 'select';
  function openImportModal(mode) {
    impMode = (mode === 'fill' || mode === 'contractor' || mode === 'family') ? mode : 'select';
    const titleEl = $('#impTitle');
    if (titleEl) titleEl.textContent = impMode === 'family' ? '👨‍👩‍👧 가족 대표 고르기' : '👥 시트에서 고객 불러오기';
    $('#impSub').textContent = impMode === 'fill'
      ? '고객을 누르면 아래 입력칸에 이름·주민번호·전화번호·주소·직업·계좌가 채워집니다.'
      : impMode === 'contractor'
        ? '계약자로 쓸 분을 고르면 성명·주민번호와 계좌가 계약자 칸에 채워집니다. (이 기기 고객 · 시트 고객)'
        : impMode === 'family'
          ? '가족 대표로 쓸 분을 누르면 가족 대표 칸에 이름이 들어갑니다. 관계는 (부)·(모)처럼 덧붙일 수 있습니다. (이 기기 고객 · 시트 고객)'
          : '이름 · 전화번호로 검색하고, 고객을 누르면 2단계 고객으로 불러옵니다.';
    // 가족 대표 고르기는 이 기기 목록이 기준이라 시트 새로고침·연동 설정 줄은 숨긴다
    if ($('#impRowBtns')) $('#impRowBtns').classList.toggle('hidden', impMode === 'family');
    $('#impSearch').value = '';
    $('#importModal').classList.remove('hidden');
    renderImportList();
    if (sheetConnected()) {
      fetchSheetCustomers().then(renderImportList).catch(() => renderImportList());
    }
  }
  function closeImportModal() { $('#importModal').classList.add('hidden'); }

  /* 계약자 후보 — 이 기기 고객(주민번호 복호화 가능) 먼저, 이어서 시트 고객 */
  function contractorCandidates() {
    const out = [];
    const seen = {};
    state.customers.forEach((c) => {
      if (c.id === state.selectedId) return;            // 피보험자 본인은 계약자가 될 수 없다
      const rrn = rrnOf(c);
      const key = rrn ? ('r:' + digitsOnly(rrn)) : ('n:' + c.name);
      if (seen[key]) return;
      seen[key] = true;
      out.push({
        name: c.name, rrn: rrn, phone: c.phone || '', job: c.job || c.dept || '',
        bank: c.bank || '', account: c.account || '', holder: c.holder || c.name,
        where: '기기'
      });
    });
    (state.sheet.customers || []).forEach((c) => {
      if (c.id === state.selectedId || c.name === (currentCustomer() || {}).name) return;
      const key = c.rrn ? ('r:' + digitsOnly(c.rrn)) : ('n:' + c.name);
      if (seen[key]) return;
      seen[key] = true;
      out.push({
        name: c.name, rrn: c.rrn || '', phone: c.phone || '', job: c.job || '',
        bank: c.bank || '', account: c.account || '', holder: c.name, where: '시트'
      });
    });
    return out;
  }

  /* 가족 대표 후보 — 이 기기 고객 + 시트 고객 (수정 중인 고객 본인은 뺀다) */
  function familyCandidates() {
    const out = [];
    const seen = {};
    const add = (c, where) => {
      if (!c || !c.name) return;
      const digits = digitsOnly(c.rrn || rrnOf(c));
      const key = nameKey(c.name) + '|' + (digits || digitsOnly(c.phone));
      if (seen[key]) return;
      seen[key] = true;
      out.push({
        name: c.name, rrn: digits, phone: c.phone || '', familyHead: c.familyHead || '',
        birth: birthGenderOf(c), where: where
      });
    };
    state.customers.forEach((c) => { if (!editing || c.id !== editing.id) add(c, '기기'); });
    (state.sheet.customers || []).forEach((c) => add(c, '시트'));
    return out;
  }

  function chooseFamilyHead(c) {
    if (!c || !c.name) return;
    const el = $('#cFamilyHead');
    if (el) el.value = c.name;
    closeImportModal();
    toast(c.name + ' 님을 가족 대표로 넣었습니다. 관계는 (부)처럼 덧붙일 수 있습니다.', 3000);
  }

  function renderImportList() {
    const box = $('#impList');
    if (!box) return;
    const q = ($('#impSearch').value || '').trim().toLowerCase();
    const qd = digitsOnly(q);
    box.innerHTML = '';

    if (impMode === 'family') {
      let list = familyCandidates();
      if (q) {
        list = list.filter((c) => {
          if (String(c.name).toLowerCase().indexOf(q) >= 0) return true;
          if (String(c.familyHead || '').toLowerCase().indexOf(q) >= 0) return true;
          if (qd && digitsOnly(c.phone).indexOf(qd) >= 0) return true;
          return false;
        });
      }
      $('#impCount').textContent = q ? '검색 결과 ' + list.length + '건' : '저장된 고객 ' + list.length + '명';
      if (!list.length) {
        box.innerHTML = '<div class="empty-state">' + (q
          ? '검색 결과가 없습니다.<br>성함 또는 연락처로 다시 검색하세요.'
          : '고를 고객이 없습니다.<br>가족 대표 칸에 이름을 직접 입력해도 됩니다.') + '</div>';
        return;
      }
      list.slice(0, 60).forEach((c) => {
        const item = document.createElement('button');
        item.className = 'imp-item';
        item.innerHTML =
          '<div class="imp-body"><div class="imp-name">' + esc(c.name) +
            '<span class="imp-badge">' + esc(c.where) + '</span>' +
            (c.birth ? '<span class="imp-badge">' + esc(c.birth.label) + '</span>' : '') + '</div>' +
          '<div class="imp-meta">' + esc([c.phone, c.familyHead ? '가족대표 ' + c.familyHead : ''].filter(Boolean).join(' · ') || '—') + '</div></div>' +
          '<span class="imp-go">고르기 ›</span>';
        item.addEventListener('click', () => chooseFamilyHead(c));
        box.appendChild(item);
      });
      return;
    }

    if (impMode === 'contractor') {
      let list = contractorCandidates();
      if (q) {
        list = list.filter((c) => {
          if (String(c.name).toLowerCase().indexOf(q) >= 0) return true;
          if (qd && digitsOnly(c.phone).indexOf(qd) >= 0) return true;
          return false;
        });
      }
      $('#impCount').textContent = q ? '검색 결과 ' + list.length + '건' : '저장된 고객 ' + list.length + '명';
      if (!list.length) {
        box.innerHTML = '<div class="empty-state">' + (q
          ? '검색 결과가 없습니다.<br>성함 또는 전화번호로 다시 검색하세요.'
          : '불러올 고객이 없습니다. 2단계에서 고객을 먼저 등록하거나, 계약자 칸에 직접 입력하세요.') + '</div>';
        return;
      }
      list.slice(0, 60).forEach((c) => {
        const item = document.createElement('button');
        item.className = 'imp-item';
        item.innerHTML =
          '<div class="imp-body"><div class="imp-name">' + esc(c.name) +
            '<span class="imp-badge">' + esc(c.where) + '</span>' +
            (digitsOnly(c.rrn).length === 13 ? '' : '<span class="imp-badge warn">주민번호 없음</span>') + '</div>' +
          '<div class="imp-meta">' + esc([c.phone, c.bank, c.account].filter(Boolean).join(' · ') || '—') + '</div></div>' +
          '<span class="imp-go">계약자로 ›</span>';
        item.addEventListener('click', () => chooseContractor(c));
        box.appendChild(item);
      });
      return;
    }

    if (!sheetConnected()) {
      $('#impCount').textContent = '';
      box.innerHTML = '<div class="empty-state">구글 시트가 연결되지 않았습니다.<br>☁️ 연동 설정에서 웹앱 URL을 먼저 저장하세요.</div>';
      return;
    }
    let list = state.sheet.customers || [];
    if (q) {
      list = list.filter((c) => {
        if (String(c.name).toLowerCase().indexOf(q) >= 0) return true;
        if (qd && digitsOnly(c.phone).indexOf(qd) >= 0) return true;
        return false;
      });
    }
    $('#impCount').textContent = state.sheet.loadedAt
      ? (q ? '검색 결과 ' + list.length + '건' : '시트 고객 ' + list.length + '명')
      : '시트에서 고객 목록을 불러오는 중…';
    if (!list.length) {
      box.innerHTML = '<div class="empty-state">' +
        (q ? '검색 결과가 없습니다.<br>성함 또는 전화번호로 다시 검색하세요.'
           : (state.sheet.loadedAt ? '시트 고객정보 탭이 비어 있습니다.<br>청구서를 발행하면 자동으로 채워집니다.'
                                   : '불러오는 중…')) + '</div>';
      return;
    }
    list.slice(0, 60).forEach((sc) => {
      hydrateSheetCustomer(sc);
      // 동명이인·생년·가족 대표를 보여 목록에서도 어느 분인지 가른다 (v1.10)
      const bg = birthGenderOf(sc);
      const fam = String(sc.familyHead || '').trim();
      const sheetDup = (state.sheet.customers || []).filter((x) => nameKey(x.name) === nameKey(sc.name)).length;
      const dupN = Math.max(sheetDup, sameNameCustomers(sc.name).length);
      const item = document.createElement('button');
      item.className = 'imp-item';
      item.innerHTML =
        '<div class="imp-body"><div class="imp-name">' + esc(sc.name) +
          (sc.enc ? '<span class="imp-badge">🔒 암호화</span>' : '') +
          sheetLockBadge(sc) +
          (bg ? '<span class="imp-badge">' + esc(bg.label) + '</span>' : '') +
          (dupN > 1 ? '<span class="imp-badge warn">⚠️ 동명이인 ' + dupN + '명</span>' : '') + '</div>' +
        '<div class="imp-meta">' + esc([sc.phone, sc.job, fam ? '가족대표 ' + fam : '', sc.address]
          .filter(Boolean).join(' · ') || '—') + '</div></div>' +
        '<span class="imp-go">' + (impMode === 'fill' ? '채우기 ›' : '불러오기 ›') + '</span>';
      item.addEventListener('click', () => chooseSheetCustomer(sc));
      box.appendChild(item);
    });
  }

  /* 저장 고객에서 계약자 정보 채우기 */
  function chooseContractor(c) {
    if (!c || !c.name) return;
    state.opts.contractorSame = false;
    state.contractor = {
      name: c.name, rrn: c.rrn || '', relation: state.contractor.relation || '',
      phone: c.phone || '', bank: c.bank || '', account: c.account || '', holder: c.holder || c.name
    };
    $('#chkContractorSame').checked = false;
    $('#contractorFields').classList.remove('hidden');
    if ($('#fContractorName')) $('#fContractorName').value = c.name;
    if ($('#fContractorRrn')) $('#fContractorRrn').value = c.rrn ? prettyRrn(c.rrn) : '';
    if ($('#chkContractorAccount')) $('#chkContractorAccount').checked = !!state.opts.contractorAccount;
    applyContractorAccount();
    renderContractorUI();
    closeImportModal();
    toast(c.name + ' 님을 계약자로 채웠습니다.' + (c.rrn ? '' : ' 주민번호는 직접 입력하세요.'), 3000);
  }

  function chooseSheetCustomer(sc) {
    hydrateSheetCustomer(sc);        // 잠금 해제 상태면 그 자리에서 암호문을 푼다 (v1.12.0)
    if (impMode === 'contractor') {
      chooseContractor({ name: sc.name, rrn: sc.rrn, phone: sc.phone, bank: sc.bank, account: sc.account, holder: sc.name });
      return;
    }
    if (impMode === 'fill') {
      fillCustomerForm(sc);
      closeImportModal();
      toast(sc.name + ' 고객 정보를 입력칸에 채웠습니다. 저장을 누르세요.', 3000);
      return;
    }
    applySheetCustomer(sc, false);
  }

  /* 시트 고객을 2단계 고객으로 선택 — 잠금을 풀고 이 기기에도 암호화해 저장한 뒤 3단계로 간다.
     ☁️ 시트 고객 목록(선택)과 2단계 검색 결과 카드가 같이 쓴다 (v1.10.2). */
  function applySheetCustomer(sc, fromCard) {
    ensureUnlocked(() => {
      hydrateSheetCustomer(sc);
      const local = upsertLocalFromSheet(sc);
      state.selectedId = local.id;
      store.saveCustomers();
      renderCustomers();
      renderCustomerLine();
      prefillFromCustomer(local, true);
      updateNextState();
      closeImportModal();
      toast(local.name + ' 고객을 ' + (fromCard ? '시트에서 불러와 이 기기에도 저장했습니다. ' : '불러왔습니다. ') +
        '청구 내용을 입력하세요.', 2800);
      go(3);
    });
  }

  /* 시트에만 있는 고객의 ✏️ — 시트 내용 그대로 수정 창을 연다. 저장하면 시트에도 반영된다. */
  function openSheetCustomerEdit(sc) {
    ensureUnlocked(() => {
      hydrateSheetCustomer(sc);
      const local = upsertLocalFromSheet(sc);
      store.saveCustomers();
      renderCustomers();
      openCustomerModal(local);
      toast(sc.name + ' 고객을 시트에서 가져왔습니다. 고친 뒤 저장하면 구글 시트에도 반영됩니다.', 3400);
    });
  }

  function upsertLocalFromSheet(sc) {
    const rrn = digitsOnly(sc.rrn);
    const phone = digitsOnly(sc.phone);
    const found = state.customers.find((c) => {
      if (c.name !== sc.name) return false;
      const cr = digitsOnly(rrnOf(c));
      if (rrn && cr) return cr === rrn;
      return !!(phone && digitsOnly(c.phone) === phone);
    });
    const payload = {
      name: sc.name, phone: sc.phone, address: sc.address,
      familyHead: sc.familyHead || '',
      memo: sc.memo || '',
      email: '', company: '', dept: '', job: sc.job,
      bank: sc.bank, holder: sc.name, account: sc.account,
      fromSheet: true, sheetRow: sc.row || 0, updatedAt: new Date().toISOString()
    };
    if (rrn) payload.rrnEnc = crypt.enc(rrn, state.master);
    if (found) {
      Object.assign(found, payload);
      return found;
    }
    const created = Object.assign({ id: store.nextId() }, payload);
    state.customers.unshift(created);
    return created;
  }

  function fillCustomerForm(sc) {
    $('#cName').value = sc.name || '';
    $('#cRrn').value = sc.rrn ? prettyRrn(sc.rrn) : '';
    $('#cPhone').value = sc.phone || '';
    $('#cAddress').value = sc.address || '';
    $('#cJob').value = sc.job || '';
    $('#cBank').value = sc.bank || '';
    $('#cHolder').value = sc.name || '';
    $('#cAccount').value = sc.account || '';
    $('#cFamilyHead').value = sc.familyHead || '';
    $('#custError').textContent = '';
  }

  /* ---------------- 발행 시 시트 자동 저장 ---------------- */
  function deriveTreatType() {
    const manual = $('#fTreatType') ? $('#fTreatType').value : '';
    if (manual) return manual;
    const cov = Array.isArray(state.claims.claimCoverage) ? state.claims.claimCoverage : [];
    // 수술 > 입원 > 통원 > 진단 순으로 대표 치료구분을 고른다
    if (cov.indexOf('수술') >= 0 || cov.indexOf('수술비') >= 0) return '수술';
    if (state.claims.treatType === '입원' || cov.indexOf('입원') >= 0) return '입원';
    if (state.claims.treatType === '통원' || cov.indexOf('통원') >= 0) return '통원';
    if (cov.indexOf('진단') >= 0 || cov.indexOf('진단비') >= 0) return '진단';
    return '';
  }

  function renderSheetSaveBox() {
    const chk = $('#chkSheetAuto');
    if (chk) chk.checked = state.settings.sheetAuto !== false;
    const note = $('#sheetSaveNote');
    if (!note) return;
    if (!sheetConnected()) {
      note.textContent = '☁️ 구글 시트를 연결하면 발행할 때마다 고객정보·청구이력이 자동으로 쌓입니다.';
      return;
    }
    note.textContent = '시트에 기록될 치료구분: ' + (deriveTreatType() || '미지정') +
      (selectedTemplates().length > 1 ? ' · 보험사별 ' + selectedTemplates().length + '건 기록' : '') +
      (state.settings.sheetAuto === false ? ' · 자동 저장 꺼짐 (아래 버튼으로 직접 저장)' : ' · 발행하면 자동으로 저장됩니다.');
  }

  async function saveClaimToSheet(out, rec, tplArg) {
    if (!sheetConnected()) return null;
    const cust = currentCustomer();
    if (!cust) return null;
    const note = $('#sheetSaveNote');
    // 잠금 상태에서는 암호문을 만들 수 없다 — 평문을 시트로 보내지 않기 위해 건너뛴다 (v1.12.0)
    if (!isUnlocked()) {
      if (note) note.textContent = '⚠️ 시트 저장은 잠금 해제 후 가능합니다 (개인정보를 암호화해 저장합니다).';
      toast('시트 저장은 잠금을 풀고 다시 시도하세요.', 3200);
      return null;
    }
    if (!(await ensureSheetVersion())) {
      if (note) note.textContent = '⚠️ ' + sheetOldScriptMsg();
      toast('시트 스크립트를 v1.8.0으로 다시 배포해야 저장할 수 있습니다.', 4200);
      return null;
    }
    const tpl = tplArg || state.template || {};
    // 계약자를 분리 입력했으면 청구이력 메모에 [계약자: 이름] 을 함께 남긴다 (열 구조는 그대로)
    const cTag = state.opts.contractorSame === false ? contractorMemoTag(contractorData()) : '';
    const userMemo = ($('#fSheetMemo') ? $('#fSheetMemo').value : '').trim();
    const memo = [userMemo, cTag].filter(Boolean).join(' ').trim();
    // 시트로 나가는 원문 — 이름·가족대표 외에는 모두 이 암호문 안에만 담긴다 (v1.12.7)
    const plain = {
      rrn: digitsOnly(rrnOf(cust)),
      phone: cust.phone || '',
      address: cust.address || '',
      familyHead: cust.familyHead || '',
      job: [cust.dept, cust.job].filter(Boolean).join(' / '),
      bank: ($('#fBank').value || '').trim() || cust.bank || '',
      account: ($('#fAccount').value || '').trim() || cust.account || '',
      memo: memo,
      hospital: ($('#fHospital').value || '').trim(),
      diagnosis: ($('#fDiagnosis').value || '').trim(),
      insurer: tpl.insurer || '',
      treatType: deriveTreatType(),
      accidentDate: normDateKeep($('#fAccidentDate').value),
      status: rec ? claimStatusOf(rec) : '접수완료',
      statusMemo: rec ? (rec.progressMemo || '') : ''
    };
    // 청구이력 칸(보험사·치료구분·진행상태·진행메모)은 가리고, 사고일은 숫자 그대로 남긴다 (v1.12.9)
    const hist = maskedHistoryFields(plain);
    const encPayload = encSheetData(plain);
    const payload = Object.assign({
      action: 'saveClaim',
      name: cust.name,
      familyHead: plain.familyHead,
      row: cust.sheetRow || sheetRowForCustomer(cust.name, plain.rrn, plain.phone),
      insurers: hist.insurer ? [hist.insurer] : [],
      treatType: hist.treatType,
      accidentDate: hist.accidentDate,
      status: hist.status || MASK_TEXT,
      statusMemo: hist.statusMemo
    }, maskedSheetFields(plain), {
      hospital: hist.hospital,
      diagnosis: hist.diagnosis,
      encPayload: encPayload,
      keyHash: sheetKeyHash(plain.rrn, plain.phone)
    });
    if (note) note.textContent = '☁️ 구글 시트에 저장하는 중…';
    try {
      let res;
      try {
        res = await api.post(payload);
      } catch (postErr) {
        // 웹: POST가 막히면 JSONP(GET)로 한 번 더 시도
        // 미니앱: 중계가 실패한 것이므로 GET 재시도는 같은 실패에 중복 기록 위험만 더한다
        if (api.isMiniApp()) throw postErr;
        res = await api.saveClaimGet(payload);
      }
      if (!res || !res.ok) throw new Error((res && res.error) || '저장 실패');
      // 다음 저장에서 같은 고객 행을 바로 찾도록 행 번호를 기억한다 (v1.12.0)
      if (res.customer && res.customer.row) {
        cust.sheetRow = res.customer.row;
        store.saveCustomers();
      }
      if (rec) {
        rec.sheetSaved = true;
        // 나중에 진행상태·메모를 이 행에 바로 반영할 수 있게 행 번호와 등록시각을 기억한다
        if (res.history && res.history.row) rec.sheetRow = res.history.row;
        if (res.at) rec.sheetStamp = res.at;
        rec.sheetEnc = encPayload;       // 같은 기준의 암호문을 기억해 두면 상태 변경 때 다시 읽지 않는다
        rec.sheetStatusPending = false;
        store.saveClaims();
      }
      // 청구 대기에서 시작한 건이면 이 시점(청구이력 기록)에 '청구 완료'로 올린다 (v1.15.0)
      if (state.queueClaim) queueAfterSheetSave();
      const created = res.customer && res.customer.status === 'created';
      if (note) note.textContent = '✅ 시트에 기록했습니다 · ' + ((tpl.shortName || tpl.insurer) ? (tpl.shortName || tpl.insurer) + ' · ' : '') + (created ? '고객정보 새로 추가' : '고객정보 갱신') + ' · 청구이력 1건 추가';
      toast('구글 시트에 기록했습니다.' + ((tpl.shortName || tpl.insurer) ? ' (' + (tpl.shortName || tpl.insurer) + ')' : ''), 2400);
      return res;
    } catch (e) {
      if (note) note.textContent = '⚠️ 시트 저장 실패 · ' + (e.message || e) + ' (인터넷·배포 설정을 확인하세요)';
      toast('시트 저장에 실패했습니다. 이 기기에는 저장되어 있습니다.', 3200);
      return null;
    }
  }

  async function saveCurrentClaim() {
    if (!sheetConnected()) { toast('☁️ 구글 시트를 먼저 연결하세요.'); openSheetModal(); return; }
    if (!state.pdfBlob) { toast('먼저 청구서를 만드세요.'); return; }
    // 보험사를 여러 곳 발행했으면 아직 기록되지 않은 보험사만 저장한다
    const pending = state.results.filter((r) => r.rec && !r.rec.sheetSaved);
    if (!pending.length) {
      const rec = state.claimLog.find((c) => c.id === state.lastClaimId) || null;
      if (rec && rec.sheetSaved) { toast('이 청구는 이미 시트에 기록되어 있습니다.', 2600); return; }
      await saveClaimToSheet(state.result, rec);
      return;
    }
    for (let i = 0; i < pending.length; i++) {
      const r = pending[i];
      if (state.results.length > 1) toast('시트에 기록 중… (' + (i + 1) + '/' + pending.length + ')', 1400);
      await saveClaimToSheet(r, r.rec, r.tpl);
    }
  }

  async function checkSheetOnLoad() {
    if (!sheetConnected()) return;
    try {
      const res = await api.ping();
      state.sheet.online = !!(res && res.ok);
      if (res && res.ok && res.version) state.sheet.version = String(res.version);
    } catch (e) { state.sheet.online = false; }
    updateSheetStatus();
  }

  /* ---------------- 잠금 ---------------- */
  function isUnlocked() { return !!state.master; }
  function setLockIcon() {
    const b = $('#btnLock');
    b.textContent = isUnlocked() ? '🔓' : '🔒';
    b.classList.toggle('on', isUnlocked());
  }
  let unlockAfter = null;
  function openUnlock(after) {
    $('#masterInput').value = '';
    $('#masterError').textContent = '';
    $('#unlockModal').classList.remove('hidden');
    setTimeout(() => $('#masterInput').focus(), 120);
    unlockAfter = after || null;
  }
  function doUnlock() {
    const pass = $('#masterInput').value;
    if (!pass) { $('#masterError').textContent = '비밀번호를 입력하세요.'; return; }
    if (!verifyMaster(pass)) { $('#masterError').textContent = '비밀번호가 맞지 않습니다.'; return; }
    state.master = pass;
    $('#unlockModal').classList.add('hidden');
    setLockIcon();
    hydrateSheetCache();          // 이미 받아 둔 시트 목록의 암호문을 그 자리에서 푼다 (v1.12.0)
    if (!$('#sheetModal').classList.contains('hidden')) renderSheetPanel();
    if (!$('#importModal').classList.contains('hidden')) renderImportList();
    renderCustomers();
    ensureSheetCustomersLoaded();
    toast('잠금이 해제되었습니다.');
    const after = unlockAfter; unlockAfter = null;
    if (typeof after === 'function') after();
  }
  function ensureUnlocked(after) {
    if (isUnlocked()) { after(); return; }
    openUnlock(after);
  }

  /* ---------------- 템플릿 ---------------- */
  // 피클 미니앱은 폴더에 .pdf·.json 을 담을 수 없다. 같은 내용을 JS로 함께 넣어 두고
  // (tools/sync_miniapp.sh 이 생성) 파일 읽기가 실패하면 그쪽을 쓴다. 오피스는 늘 파일을 읽는다.
  function injectScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('불러오지 못했습니다: ' + src));
      document.body.appendChild(s);
    });
  }
  async function loadTemplates() {
    let data = null;
    try {
      const res = await fetch('templates/forms.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.json();
    } catch (e) {
      if (!window.__CM_FORMS) await injectScript('templates/forms.js');
      data = window.__CM_FORMS;
      if (!data) throw new Error('양식 정보를 찾지 못했습니다.');
    }
    state.templates = data.templates || [];
    state.templates.forEach((t) => { t.pageIndex = t.pageIndex || 0; });
  }

  /* 양식 PDF 바이트 — 오피스는 파일, 미니앱은 base64 로 내장한 조각 */
  async function templateBytes(file) {
    try {
      const res = await fetch(file, { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.arrayBuffer();
    } catch (e) {
      window.__CM_TPL = window.__CM_TPL || {};
      if (!window.__CM_TPL[file]) {
        await injectScript(file.replace(/\.pdf$/i, '') + '.b64.js');
      }
      const b64 = window.__CM_TPL[file];
      if (!b64) throw new Error('양식을 찾지 못했습니다: ' + file);
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out.buffer;
    }
  }

  /* ---------------- 보험사 선택 (복수 토글) ---------------- */
  function selectedTemplates() {
    const list = state.selectedIds
      .map((id) => state.templates.find((t) => t.id === id))
      .filter(Boolean);
    if (!list.length && state.template) return [state.template];
    return list;
  }
  function selectedNames() {
    return selectedTemplates().map((t) => t.shortName || t.insurer);
  }
  /* 여러 보험사를 골라도 2~5단계 칩이 빠지는 곳 없이 보이도록 체크 항목을 합친다.
     보험사마다 같은 뜻을 다른 코드로 쓰므로(진단 vs 진단비) 표시 이름 기준으로 중복을 걷어낸다. */
  function mergedChecks() {
    const out = {};
    const seen = {};
    selectedTemplates().forEach((t) => {
      Object.keys(t.checks || {}).forEach((g) => {
        const map = t.checks[g] || {};
        out[g] = out[g] || {};
        Object.keys(map).forEach((v) => {
          const lab = g + '|' + (CHIP_LABEL[v] || v);
          if (seen[lab]) return;
          seen[lab] = true;
          out[g][v] = map[v];
        });
      });
    });
    return out;
  }
  /* 고른 값(코드)을 해당 보험사 양식의 같은 칸으로 옮긴다 */
  function resolveCheckValue(tpl, group, val) {
    if (!val) return null;
    const map = ((tpl && tpl.checks) || {})[group] || {};
    if (map[val]) return val;
    const want = CHIP_LABEL[val] || val;
    return Object.keys(map).find((k) => (CHIP_LABEL[k] || k) === want) || null;
  }
  function mergedOptionalFields() {
    const seen = {};
    const out = [];
    selectedTemplates().forEach((t) => {
      (t.optionalFields || []).forEach((k) => { if (!seen[k]) { seen[k] = true; out.push(k); } });
    });
    return out;
  }

  function renderInsurers() {
    const box = $('#insurerList');
    box.innerHTML = '';
    const multi = state.selectedIds.length > 1;
    state.templates.forEach((t) => {
      const idx = state.selectedIds.indexOf(t.id);
      const card = document.createElement('button');
      card.className = 'insurer-card' + (idx >= 0 ? ' selected' : '') + (multi ? ' multi' : '');
      card.dataset.id = t.id;
      card.setAttribute('aria-pressed', idx >= 0 ? 'true' : 'false');
      card.innerHTML =
        '<div class="insurer-logo" style="background:' + (t.accent || '#0e7c66') + '">' +
        (t.insurer || '').slice(0, 2) + '</div>' +
        '<div class="insurer-body"><strong>' + esc(t.shortName || t.insurer) + '</strong>' +
        '<span>' + esc(t.title || '') + '</span>' +
        '<em class="insurer-fax">' + (t.fax ? '팩스 ' + esc(t.fax) : '팩스번호 확인 필요') + '</em></div>' +
        '<div class="insurer-check">' + (idx >= 0 && multi ? String(idx + 1) : '✓') + '</div>';
      card.addEventListener('click', () => toggleTemplate(t));
      box.appendChild(card);
    });
    renderSelectBar();
  }

  function renderSelectBar() {
    const bar = $('#selBar');
    if (!bar) return;
    const names = selectedNames();
    bar.classList.toggle('hidden', !names.length);
    if (!names.length) return;
    const n = names.length;
    $('#selCount').textContent = n + '곳 선택';
    $('#selNames').textContent = names.join(' · ') +
      (n > 1 ? ' — 보험사별 청구서를 한 번에 만듭니다' : ' — 다른 보험사도 함께 고를 수 있습니다');
    $('#selClear').classList.toggle('hidden', !n);
  }

  function toggleTemplate(t) {
    const i = state.selectedIds.indexOf(t.id);
    if (i >= 0) state.selectedIds.splice(i, 1);
    else state.selectedIds.push(t.id);
    // 대표 양식은 선택 순서의 첫 보험사
    const first = selectedTemplates()[0] || null;
    const primaryChanged = (state.template && state.template.id) !== (first && first.id);
    state.template = first;
    if ($('#faxBox')) $('#faxBox').classList.add('hidden');
    // 선택이 바뀌면 지난 발행 결과는 현재 선택과 맞지 않으므로 접어 둔다
    clearResults();
    if (primaryChanged) initConsentForTemplate();
    renderInsurers();
    renderChips();
    renderNotify();
    renderCustomerLine();
    updateNextState();
  }

  function clearSelection() {
    state.selectedIds = [];
    state.template = null;
    clearResults();
    initConsentForTemplate();
    renderInsurers();
    renderChips();
    renderNotify();
    renderCustomerLine();
    updateNextState();
  }

  /* ---------------- 고객 ---------------- */
  function rrnOf(cust) {
    if (!cust || !cust.rrnEnc) return '';
    if (!isUnlocked()) return '';
    return crypt.dec(cust.rrnEnc, state.master) || '';
  }

  /* ---------------- 동명이인 · 가족 대표 (v1.10) ---------------- */
  /* 이름 비교는 공백을 지운 기준으로 한다 ('홍 길동' = '홍길동') */
  function nameKey(name) { return String(name || '').replace(/\s+/g, ''); }

  /* 고객의 주민번호 13자리 — 이 기기 고객은 잠금 해제 상태에서만, 시트 고객은 그대로 */
  function rrnDigitsOf(c) {
    if (!c) return '';
    const plain = digitsOnly(c.rrn || c.rrnText || '');
    if (plain.length === 13) return plain;
    const fromSheet = digitsOnly(c._sheetRrn || '');   // 시트에서 보완한 번호 (v1.10.2)
    if (fromSheet.length === 13) return fromSheet;
    return digitsOnly(rrnOf(c));
  }

  /* 생년(YY년생)과 성별 — 뒷자리 1·3·5·7=남, 2·4·6·8=여 (9·0은 외국인) */
  function birthGenderOf(c) {
    const d = rrnDigitsOf(c);
    if (d.length !== 13) return null;
    const g = d.charAt(6);
    const gender = '13579'.indexOf(g) >= 0 ? '남' : ('24680'.indexOf(g) >= 0 ? '여' : '');
    if (!gender) return null;
    return { yy: d.slice(0, 2), gender: gender, label: d.slice(0, 2) + '년생 · ' + gender };
  }

  /* 같은 이름(공백 제거) 고객 수 — 2명 이상이면 동명이인. withSheet면 시트에만 있는 같은 이름도 센다. */
  function dupNameCount(c, withSheet) {
    const k = nameKey(c && c.name);
    if (!k) return 0;
    let n = state.customers.filter((x) => nameKey(x.name) === k).length;
    if (withSheet) {
      (state.sheet.customers || []).forEach((sc) => {
        if (nameKey(sc.name) !== k) return;
        // 이 기기에도 같은 사람이 있으면 위에서 이미 셌으므로 건너뛴다
        if (state.customers.some((x) => sameSheetPerson(x, sc))) return;
        n += 1;
      });
    }
    return n;
  }
  function sameNameCustomers(name) {
    const k = nameKey(name);
    if (!k) return [];
    return state.customers.filter((x) => nameKey(x.name) === k);
  }
  function findCustomerByName(name) {
    const k = nameKey(name);
    if (!k) return null;
    return state.customers.find((x) => nameKey(x.name) === k) ||
      (state.sheet.customers || []).find((x) => nameKey(x.name) === k) || null;
  }

  /* 중복 등록 확인창에 보여줄 기존 고객 요약 — 생년·성별(또는 마스킹 주민번호) · 연락처 · 가족 대표 */
  function customerSummaryLine(c) {
    const bg = birthGenderOf(c);
    let rrnText = bg ? bg.label : '';
    if (!rrnText && c.rrn) rrnText = maskRrn(c.rrn);
    if (!rrnText && isUnlocked() && rrnOf(c)) rrnText = maskRrn(rrnOf(c));
    return '· ' + [c.name, rrnText, c.phone, c.familyHead ? '가족대표 ' + c.familyHead : '']
      .filter(Boolean).join(' · ');
  }

  /* '홍길동 (부)' → '홍길동' — 이름만 필요할 때 쓴다 */
  function familyHeadName(v) {
    return String(v || '').replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').trim();
  }
  /* '홍길동 (부)' → '부' — 추천 계약자의 관계로 쓴다 */
  function familyHeadRelation(v) {
    const m = String(v || '').match(/\(([^)]*)\)/);
    return m ? m[1].trim() : '';
  }

  /* 주소를 '경기 하남시 감이동'처럼 동네까지만 줄인다 */
  function shortAddress(addr) {
    const toks = String(addr || '').replace(/,/g, ' ').split(/\s+/).filter(Boolean);
    if (!toks.length) return '';
    const noDigit = (t) => !/[0-9]/.test(t);
    const dongIdx = toks.findIndex((t) => /^[가-힣]+(동|읍|면|리|가)$/.test(t) && noDigit(t));
    if (dongIdx >= 0) return toks.slice(Math.max(0, dongIdx - 2), dongIdx + 1).filter(noDigit).join(' ');
    // 동 이름이 없으면 숫자 붙은 번지·호수를 걷어내고 앞 2~3어절
    return toks.map((t) => t.replace(/[0-9].*$/, '')).filter((t) => t.length >= 2).slice(0, 3).join(' ');
  }

  function matchCustomer(c, q, qd) {
    const ql = String(q || '').toLowerCase();
    const name = String(c.name || '').toLowerCase();
    if (name.indexOf(ql) >= 0) return true;
    if (name.replace(/\s/g, '').indexOf(ql.replace(/\s/g, '')) >= 0) return true;
    if (qd) {
      const phone = digitsOnly(c.phone);
      if (phone && phone.indexOf(qd) >= 0) return true;
    }
    // 가족 대표 이름으로 찾으면 그 가족이 함께 나온다 (v1.10)
    const fam = String(c.familyHead || '').toLowerCase();
    if (fam && fam.indexOf(ql) >= 0) return true;
    if (fam && nameKey(fam).indexOf(nameKey(ql)) >= 0 && nameKey(ql)) return true;
    const hay = [c.phone, c.company, c.address, c.email].join(' ').toLowerCase();
    return hay.indexOf(ql) >= 0;
  }

  /* ---------------- 시트 고객 통합 검색 (v1.10.2) ---------------- */
  function sheetRrnOf(c) { return digitsOnly(c && (c.rrn || c.rrnText || c._sheetRrn)); }

  /* 같은 사람인지 — 이름 + 주민번호, 한쪽에 주민번호가 없으면 이름 + 전화번호 */
  function sameSheetPerson(local, sc) {
    if (!local || !sc) return false;
    if (nameKey(local.name) !== nameKey(sc.name)) return false;
    const lr = rrnDigitsOf(local);
    const sr = sheetRrnOf(sc);
    if (lr && sr) return lr === sr;
    const lp = digitsOnly(local.phone);
    const sp = digitsOnly(sc.phone);
    return !!(lp && sp && lp === sp);
  }

  /* 이 기기 고객 + 같은 사람의 시트 정보 — 비어 있는 칸만 시트 값으로 채운다 */
  function mergeSheetIntoLocal(local, sc) {
    const d = Object.assign({}, local);
    ['phone', 'familyHead', 'address', 'job', 'bank', 'account', 'memo'].forEach((k) => {
      if (!String(d[k] == null ? '' : d[k]).trim() && String(sc[k] || '').trim()) d[k] = sc[k];
    });
    if (!rrnDigitsOf(local) && sheetRrnOf(sc)) d._sheetRrn = sheetRrnOf(sc);
    d._sheet = sc;
    return d;
  }

  /* 시트에만 있는 고객을 카드로 그리기 위한 표시용 객체 */
  function sheetDisplayCustomer(sc) {
    return {
      id: '', name: sc.name, phone: sc.phone || '', familyHead: sc.familyHead || '',
      address: sc.address || '', job: sc.job || '', bank: sc.bank || '',
      account: sc.account || '', memo: sc.memo || '',
      _sheetRrn: sheetRrnOf(sc), _sheetOnly: true, _sheet: sc, fromSheet: true
    };
  }

  /* 검색어에 맞는 카드 — 이 기기 고객 먼저, 이어서 시트 고객. 같은 사람은 한 장으로 합친다. */
  function customerSearchEntries(q, qd) {
    const sheetList = state.sheet.customers || [];
    const byName = {};       // 이름(공백 제거) → 시트 고객 index 목록 — 이름이 같은 것끼리만 비교한다
    sheetList.forEach((sc, i) => {
      const k = nameKey(sc.name);
      if (!k) return;
      (byName[k] || (byName[k] = [])).push(i);
    });
    const pairOf = {};       // 이 기기 고객 id → 같은 사람의 시트 고객
    const twinOf = {};       // 시트 고객 index → 같은 사람의 이 기기 고객
    state.customers.forEach((local) => {
      const list = byName[nameKey(local.name)] || [];
      for (let j = 0; j < list.length; j++) {
        const i = list[j];
        if (twinOf['s' + i]) continue;
        if (!sameSheetPerson(local, sheetList[i])) continue;
        pairOf[local.id] = sheetList[i];
        twinOf['s' + i] = local;
        break;
      }
    });
    const entries = [];
    const picked = {};
    state.customers.forEach((local) => {
      if (!matchCustomer(local, q, qd)) return;
      picked[local.id] = true;
      const sc = pairOf[local.id] || null;
      entries.push({ c: sc ? mergeSheetIntoLocal(local, sc) : local, local: local, sheet: sc, sheetOnly: false });
    });
    sheetList.forEach((sc, i) => {
      if (!matchCustomer(sc, q, qd)) return;
      const twin = twinOf['s' + i];
      if (twin) {
        // 이 기기 카드가 이미 검색에 걸렸으면 그 카드가 같은 사람을 보여 주고 있다
        if (picked[twin.id]) return;
        picked[twin.id] = true;
        entries.push({ c: mergeSheetIntoLocal(twin, sc), local: twin, sheet: sc, sheetOnly: false });
        return;
      }
      entries.push({ c: sheetDisplayCustomer(sc), local: null, sheet: sc, sheetOnly: true });
    });
    return entries;
  }

  function renderCustomers() {
    const list = $('#customerList');
    const q = ($('#custSearch').value || '').trim();
    const qd = digitsOnly(q);
    const total = state.customers.length;
    const sheetN = (state.sheet.customers || []).length;
    const countEl = $('#custCount');
    const labelEl = $('#custListLabel');
    const mode = q ? 'search' : 'recent';
    let entries = [];
    let matched = 0;

    if (mode === 'recent') {
      // 최근 청구한 고객 → 최근 등록 고객 순으로 최대 8명 (이 기기 고객 기준)
      const recents = recentCustomerIds()
        .map((id) => state.customers.find((c) => c.id === id)).filter(Boolean)
        .slice(0, RECENT_LIMIT);
      const others = state.customers
        .filter((c) => recents.indexOf(c) < 0)
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
        .slice(0, Math.max(0, RECENT_LIMIT - recents.length));
      const locals = recents.concat(others);
      const sel = currentCustomer();
      if (sel && locals.indexOf(sel) < 0) locals.unshift(sel);
      entries = locals.map((c) => ({ c: c, local: c, sheet: null, sheetOnly: false }));
    } else {
      entries = customerSearchEntries(q, qd);
      matched = entries.length;
      if (entries.length > SEARCH_LIMIT) entries = entries.slice(0, SEARCH_LIMIT);
    }

    const sheetNote = !sheetConnected() ? ''
      : (state.sheet.loading && !state.sheet.loadedAt ? ' · ☁️ 시트 불러오는 중…'
        : (state.sheet.loadedAt ? ' · ☁️ 시트 ' + sheetN + '명' : ''));
    if (countEl) {
      countEl.textContent = mode === 'recent'
        ? '이름 또는 연락처 뒤 4자리로 검색하세요 · 이 기기 ' + total + '명' + sheetNote
        : '전체 고객 ' + total + '명' +
          (state.sheet.loadedAt ? ' + 시트 ' + sheetN + '명' : '') +
          ' 중 검색 결과 ' + matched + '건' +
          (matched > SEARCH_LIMIT ? ' (상위 ' + SEARCH_LIMIT + '건 표시)' : '');
    }
    if (labelEl) labelEl.textContent = mode === 'recent' ? '최근 청구한 고객' : '검색 결과';

    $('#lockBanner').classList.toggle('hidden', isUnlocked());
    list.innerHTML = '';
    if (!entries.length) {
      let msg;
      if (mode === 'search') {
        if (sheetConnected() && state.sheet.loading) {
          msg = '검색 결과가 없습니다.<br>☁️ 구글 시트 고객 목록을 불러오는 중입니다… 잠시 후 다시 검색해 보세요.';
        } else if (sheetConnected() && !state.sheet.loadedAt) {
          msg = '검색 결과가 없습니다.<br>☁️ 구글 시트 고객 목록을 아직 불러오지 못했습니다.<br>위의 ☁️ 시트 고객 버튼에서 다시 시도할 수 있습니다.';
        } else {
          msg = '검색 결과가 없습니다.<br>이름 또는 연락처 뒤 4자리로 다시 검색하세요.' +
            (sheetConnected() ? '<br>☁️ 시트 고객 ' + sheetN + '명도 함께 검색했습니다.' : '');
        }
      } else {
        if (!total && sheetConnected() && state.sheet.loadedAt && sheetN) {
          msg = '이 기기에는 등록된 고객이 없습니다.<br>☁️ 시트 고객 ' + sheetN + '명은 위 검색창에 이름을 넣어 찾을 수 있습니다.';
        } else {
          msg = total ? '아직 청구 이력이 없습니다.<br>＋ 새 고객으로 등록하거나 위에서 검색하세요.'
                      : '등록된 고객이 없습니다.<br>＋ 새 고객으로 추가하세요.';
        }
      }
      list.innerHTML = '<div class="empty-state">' + msg + '</div>';
      return;
    }
    entries.forEach((e) => {
      const c = e.c;
      const sheetOnly = e.sheetOnly;
      const local = e.local;
      const unlocked = isUnlocked();
      const full = local ? rrnOf(local) : '';
      const revealed = unlocked && !!(local && local._reveal);
      // 잠금 상태에서는 주민번호를 복호화할 수 없으므로 시트 번호도 마스킹만 한다
      const rrnSource = full || (unlocked ? sheetRrnOf(c) : '');
      // 검색 결과에서도 최근 청구(보험사·진단명)를 보여 동명이인을 구분한다 (v1.10)
      const last = local ? latestClaimOf(local.id) : null;
      const dupN = dupNameCount(c, !!state.sheet.loadedAt);
      const bg = birthGenderOf(c);
      const fam = String(c.familyHead || '').trim();
      const addr = shortAddress(c.address);
      const isSel = !!(local && local.id === state.selectedId);
      const card = document.createElement('div');
      card.className = 'customer-card' + (isSel ? ' selected' : '');
      card.innerHTML =
        (dupN > 1 ? '<div class="cust-dup">⚠️ 동명이인 ' + dupN + '명 · 생년·연락처로 구분하세요</div>' : '') +
        '<div class="cust-top">' +
          '<span class="cust-name">' + esc(c.name) + '</span>' +
          (bg ? '<span class="cust-tag" title="주민번호 앞 7자리 기준">' + esc(bg.label) + '</span>' : '') +
          (sheetOnly ? '<span class="cust-badge sheet" title="구글 시트에만 있는 고객 — 고르면 이 기기에도 암호화해 저장합니다">☁️ 시트</span>' : '') +
          (c.sample ? '<span class="cust-badge">테스트</span>' : '') +
          (isSel ? '<span class="cust-badge picked">선택됨</span>' : '') +
          '<button class="cust-edit" data-act="edit" title="수정">✏️</button>' +
        '</div>' +
        '<div class="cust-rrn-row">' +
          '<span class="cust-rrn ' + (revealed ? '' : 'masked') + '" data-rrn>' +
            esc(revealed ? prettyRrn(rrnSource) : maskRrn(rrnSource)) + '</span>' +
          '<button class="rrn-btn" data-act="reveal" ' + (local && unlocked ? '' : 'disabled') + '>👁 ' + (revealed ? '숨기기' : '전체보기') + '</button>' +
          '<button class="rrn-btn" data-act="copy" ' + (local && unlocked ? '' : 'disabled') + '>📋 복사</button>' +
        '</div>' +
        '<div class="cust-meta">' + esc([c.phone, c.company].filter(Boolean).join(' · ') || '—') + '</div>' +
        (fam || addr ? '<div class="cust-meta cust-meta2">' +
          (fam ? '<span class="cust-fam">👨‍👩‍👧 가족대표 ' + esc(fam) + '</span>' : '') +
          (addr ? '<span class="cust-addr">📍 ' + esc(addr) + '</span>' : '') + '</div>' : '') +
        (last ? '<div class="cust-last">최근 청구 ' + esc(fmtDay(last.at)) + ' · ' + esc(last.insurer || '') +
          (last.diagnosis ? ' · ' + esc(last.diagnosis) : (claimCoverageText(last) ? ' · ' + esc(claimCoverageText(last)) : '')) +
          '<span class="cust-st ' + statusClass(last.status) + '">' + esc(claimStatusOf(last)) + '</span></div>' : '') +
        '<div class="cust-actions">' +
          '<button class="btn ' + (isSel ? 'btn-primary' : 'btn-ghost') + ' btn-sm cust-pick" data-act="pick">' +
            (isSel ? '선택 완료' : '이 고객으로 청구') + '</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="hist">📋 이력</button>' +
        '</div>';
      card.addEventListener('click', (ev) => {
        const act = ev.target.closest('[data-act]');
        if (!act) return;
        const a = act.dataset.act;
        if (a === 'edit') {
          if (sheetOnly) openSheetCustomerEdit(e.sheet);
          else openCustomerModal(c);
          return;
        }
        if (a === 'hist') {
          if (local) openHistory(local.id);
          else toast('시트에만 있는 고객입니다. 이 고객으로 청구하면 이 기기 이력에서도 볼 수 있습니다.', 3200);
          return;
        }
        if (a === 'reveal') {
          if (sheetOnly) { openSheetCustomerEdit(e.sheet); return; }
          ensureUnlocked(() => { local._reveal = !local._reveal; renderCustomers(); });
          return;
        }
        if (a === 'copy') {
          if (sheetOnly) { openSheetCustomerEdit(e.sheet); return; }
          ensureUnlocked(async () => {
            const rrn = rrnOf(local);
            if (!rrn) return;
            try {
              await navigator.clipboard.writeText(prettyRrn(rrn));
              toast('주민번호를 복사했습니다.');
            } catch (err) {
              const ta = document.createElement('textarea');
              ta.value = prettyRrn(rrn); document.body.appendChild(ta); ta.select();
              document.execCommand('copy'); ta.remove();
              toast('주민번호를 복사했습니다.');
            }
          });
          return;
        }
        if (a === 'pick') {
          if (sheetOnly) applySheetCustomer(e.sheet, true);
          else pickCustomer(local);
        }
      });
      list.appendChild(card);
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function pickCustomer(c) {
    state.selectedId = c.id;
    renderCustomers();
    renderCustomerLine();
    prefillFromCustomer(c);
    updateNextState();
  }

  function currentCustomer() {
    return state.customers.find((c) => c.id === state.selectedId) || null;
  }

  function renderCustomerLine() {
    const c = currentCustomer();
    const line = $('#selectedCustomerLine');
    if (line) {
      const names = selectedNames();
      line.textContent = c
        ? c.name + ' · ' + maskRrn(rrnOf(c) || '') + ' · ' +
          (names.length ? names.join(' · ') + (names.length > 1 ? ' (' + names.length + '곳)' : '') : '')
        : '2단계에서 고객을 먼저 선택하세요.';
    }
  }

  function prefillFromCustomer(c, force) {
    if (!c) return;
    if (force || !$('#fBank').value) $('#fBank').value = c.bank || '';
    if (force || !$('#fHolder').value) $('#fHolder').value = c.holder || c.name || '';
    if (force || !$('#fAccount').value) $('#fAccount').value = c.account || '';
    // 1페이지 선택 기재 항목: 값만 미리 넣어 두고, 체크한 항목만 PDF에 찍는다
    const map = { fCompany: c.company, fDept: c.dept, fJob: c.job, fAddress: c.address };
    Object.keys(map).forEach((id) => {
      const el = $('#' + id);
      if (el) el.value = map[id] || '';
    });
    // 다른 분으로 바뀌었으면 계약자 입력·서명을 비우고, 그 피보험자의 직전 계약자를 찾아 추천한다
    if (state.contractorFor !== c.id) {
      state.contractorFor = c.id;
      state.opts.contractorSame = true;
      state.contractor = { name: '', rrn: '', relation: '', phone: '', bank: '', account: '', holder: '' };
      if ($('#fContractorName')) $('#fContractorName').value = '';
      if ($('#fContractorRrn')) $('#fContractorRrn').value = '';
      setContractorRelation('');
      state.signature = null;
      state.signature2 = null;
      pad.clear();
      pad2.clear();
    }
    renderContractorUI();
    resolveContractorSuggestion(c);
  }

  /* ---------------- 계약자 · 수익자 (v1.8) ----------------
     본인 청구(피보험자와 동일)면 지금까지와 똑같이 지나가고,
     분리 입력을 고르면 계약자·수익자 정보를 따로 받아 계약자 칸에 찍는다. */
  function contractorKey(cust) {
    if (!cust) return '';
    const d = digitsOnly(rrnOf(cust));                 // 잠금 해제 상태에서만 복호화된다
    if (d.length === 13) return d;
    return 'name:' + String(cust.name || '').trim();
  }
  function findContractorFor(cust) {
    if (!cust) return null;
    const k = contractorKey(cust);
    if (k && state.contractorMap[k]) return Object.assign({ _key: k }, state.contractorMap[k]);
    const kn = 'name:' + String(cust.name || '').trim();
    if (state.contractorMap[kn]) return Object.assign({ _key: kn }, state.contractorMap[kn]);
    return null;
  }
  function rememberContractor(cust) {
    if (!cust || state.opts.contractorSame) return;
    const d = contractorData();
    if (!d.name) return;
    const rec = {
      name: d.name,
      rrnEnc: (d.rrn.length === 13 && state.master) ? crypt.enc(d.rrn, state.master) : '',
      relation: d.relation,
      phone: d.phone || '', bank: d.bank || '', account: d.account || '', holder: d.holder || '',
      insuredName: cust.name,
      at: new Date().toISOString()
    };
    const key = contractorKey(cust) || ('name:' + cust.name);
    state.contractorMap[key] = rec;
    // 잠금 상태(주민번호를 복호화할 수 없을 때)에도 찾을 수 있게 이름 키에도 같이 둔다
    const nameKey = 'name:' + String(cust.name || '').trim();
    if (key !== nameKey) state.contractorMap[nameKey] = rec;
    store.saveContractors();
  }

  const RE_CONTRACTOR_MEMO = /\[?\s*(?:보험)?계약자\s*[:：]\s*([^[\]()/;,\s]+)\s*(?:\(([^)]*)\))?\]?/;
  function parseContractorMemo(memo) {
    const m = String(memo || '').match(RE_CONTRACTOR_MEMO);
    if (!m) return null;
    return { name: (m[1] || '').trim(), relation: (m[2] || '').trim() };
  }
  function contractorMemoTag(c) {
    if (!c || !c.name) return '';
    return '[계약자: ' + c.name + (c.relation ? '(' + c.relation + ')' : '') + ']';
  }

  async function ensureSheetHistory() {
    if (!sheetConnected()) return [];
    if (state.sheet.historyAt && Date.now() - state.sheet.historyAt < 5 * 60 * 1000) return state.sheet.history || [];
    const res = await api.history(60);
    if (!res || !res.ok) throw new Error((res && res.error) || '응답 오류');
    state.sheet.history = (res.history || []).map(normSheetHistory);
    state.sheet.historyAt = Date.now();
    return state.sheet.history;
  }

  const SUGGEST_SOURCE = {
    local: '이 기기에 저장된 직전 계약자',
    memo: '고객 메모',
    sheet: '구글 시트 청구이력',
    family: '가족 대표'
  };

  /* 피보험자를 고르면 직전 계약자를 찾아 추천 배너를 띄운다 */
  async function resolveContractorSuggestion(cust) {
    state.suggest = null;
    if (!cust) { renderContractorSuggest(); return null; }
    let s = null;
    const rec = findContractorFor(cust);
    if (rec && rec.name && rec.name !== cust.name) {
      s = {
        name: rec.name, relation: rec.relation || '',
        phone: rec.phone || '', bank: rec.bank || '', account: rec.account || '', holder: rec.holder || '',
        rrn: (rec.rrnEnc && state.master) ? (crypt.dec(rec.rrnEnc, state.master) || '') : '',
        source: 'local'
      };
    }
    if (!s) {
      const m = parseContractorMemo(cust.memo);
      if (m && m.name && m.name !== cust.name) {
        s = { name: m.name, relation: m.relation, phone: '', bank: '', account: '', holder: '', rrn: '', source: 'memo' };
      }
    }
    if (!s && sheetConnected()) {
      try {
        const list = await ensureSheetHistory();
        const want = String(cust.name || '').trim();
        const hit = (list || []).find((h) => String(h.name || '').trim() === want && parseContractorMemo(h.memo));
        if (hit) {
          const m = parseContractorMemo(hit.memo);
          if (m && m.name && m.name !== cust.name) {
            s = { name: m.name, relation: m.relation, phone: '', bank: '', account: '', holder: '', rrn: '', source: 'sheet' };
          }
        }
      } catch (e) { /* 시트를 못 읽으면 추천만 건너뛰다 */ }
    }
    // 직전 계약자 이력이 없으면 선택한 피보험자의 가족 대표를 계약자 후보로 쓴다 (v1.10)
    if (!s && cust.familyHead) {
      const famName = familyHeadName(cust.familyHead);
      if (famName && famName !== cust.name) {
        const hit = findCustomerByName(famName);
        s = {
          name: famName, relation: familyHeadRelation(cust.familyHead),
          phone: hit ? (hit.phone || '') : '',
          bank: hit ? (hit.bank || '') : '',
          account: hit ? (hit.account || '') : '',
          holder: hit ? (hit.name || famName) : famName,
          rrn: hit ? digitsOnly(rrnOf(hit) || hit.rrn || '') : '',
          source: 'family'
        };
      }
    }
    state.suggest = s;
    renderContractorSuggest();
    return s;
  }

  function renderContractorSuggest() {
    const box = $('#contractorSuggest');
    if (!box) return;
    const s = state.suggest;
    const cust = currentCustomer();
    if (!s || !cust || !s.name || s.name === cust.name) { box.classList.add('hidden'); return; }
    const cur = (($('#fContractorName') || {}).value || '').trim();
    if (!state.opts.contractorSame && cur === s.name) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const txt = $('#contractorSuggestText');
    if (!txt) return;
    txt.innerHTML = '💡 직전 계약자 <b>' + esc(s.name) + '</b> 님을 불러올까요?'+
      (s.relation ? ' <span>(' + esc(s.relation) + ')</span>' : '') +
      '<em>' + esc(SUGGEST_SOURCE[s.source] || '') +
      (s.rrn ? '' : ' · 주민번호는 기기에 저장된 경우에만 자동 입력됩니다') + '</em>';
  }

  function setContractorRelation(rel) {
    const sel = $('#fContractorRelation');
    const etc = $('#fContractorRelationEtc');
    if (!sel) return;
    const known = ['부모', '배우자', '자녀'];
    const v = String(rel || '').trim();
    if (!v) {
      sel.value = '';
      if (etc) etc.value = '';
    } else if (known.indexOf(v) >= 0) {
      sel.value = v;
      if (etc) etc.value = '';
    } else {
      sel.value = '기타';
      if (etc) etc.value = v;
    }
    const wrap = $('#contractorRelationEtcWrap');
    if (wrap) wrap.classList.toggle('hidden', sel.value !== '기타');
  }

  /* 수익자 계좌도 계약자 계좌 사용 */
  function applyContractorAccount() {
    if (!state.opts.contractorAccount) return;
    const c = state.contractor || {};
    if (!c.bank && !c.account) return;
    if (c.bank && $('#fBank')) $('#fBank').value = c.bank;
    if (c.account && $('#fAccount')) $('#fAccount').value = c.account;
    if ($('#fHolder')) $('#fHolder').value = c.name || c.holder || '';
    if (state.step === 6) renderSummary();
  }

  function contractorData() {
    const sel = $('#fContractorRelation');
    const etc = $('#fContractorRelationEtc');
    const rel = sel ? sel.value : '';
    const etcVal = etc ? etc.value.trim() : '';
    return {
      name: (($('#fContractorName') || {}).value || '').trim(),
      rrn: digitsOnly(($('#fContractorRrn') || {}).value || ''),
      relation: rel === '기타' ? (etcVal || '기타') : rel,
      phone: (state.contractor && state.contractor.phone) || '',
      bank: (state.contractor && state.contractor.bank) || '',
      account: (state.contractor && state.contractor.account) || '',
      holder: (state.contractor && state.contractor.holder) || ''
    };
  }

  function applyContractorSuggestion(s) {
    if (!s || !s.name) return;
    state.opts.contractorSame = false;
    state.opts.contractorAccount = true;
    state.contractor = {
      name: s.name, rrn: s.rrn || '', relation: s.relation || '',
      phone: s.phone || '', bank: s.bank || '', account: s.account || '', holder: s.holder || s.name
    };
    $('#chkContractorSame').checked = false;
    if ($('#fContractorName')) $('#fContractorName').value = s.name;
    if ($('#fContractorRrn')) $('#fContractorRrn').value = s.rrn ? prettyRrn(s.rrn) : '';
    setContractorRelation(s.relation);
    if ($('#chkContractorAccount')) $('#chkContractorAccount').checked = true;
    applyContractorAccount();
    renderContractorUI();
    toast("직전 계약자 '" + s.name + "' 님을 불러왔습니다.", 2600);
  }

  function renderContractorUI() {
    const cust = currentCustomer();
    const same = !!state.opts.contractorSame;
    const chk = $('#chkContractorSame');
    if (chk) chk.checked = same;
    const hint = $('#contractorSameHint');
    if (hint) hint.textContent = same
      ? '본인 청구 — 계약자·수익자 칸에 피보험자 정보가 그대로 찍힙니다'
      : '계약자·수익자를 따로 받아 각 칸에 나눠 찍습니다';
    const fields = $('#contractorFields');
    if (fields) fields.classList.toggle('hidden', same);
    const acct = $('#chkContractorAccount');
    if (acct) acct.checked = !!state.opts.contractorAccount;
    const sel = $('#fContractorRelation');
    const etcWrap = $('#contractorRelationEtcWrap');
    if (sel && etcWrap) etcWrap.classList.toggle('hidden', sel.value !== '기타');
    const who = $('#contractorWho');
    if (who) {
      const d = contractorData();
      who.textContent = !cust ? '고객을 먼저 선택하세요'
        : same ? (cust.name + ' 본인 청구 — 계약자·수익자도 같은 분')
        : ((d.name || '계약자 미입력') + ' 님으로 분리 입력');
    }
    const note = $('#contractorNote');
    if (note && cust && !same) {
      const d = contractorData();
      if (!d.name) note.textContent = '계약자 성명을 입력하면 청구서 계약자 칸에 이 분 정보가 찍힙니다.';
      else if (d.rrn.length !== 13) note.textContent = '계약자 주민번호 13자리를 넣으면 주민번호 칸까지 채워집니다. 없으면 그 칸만 비워 둡니다.';
      else note.textContent = '계약자 · 수익자 = ' + d.name + (d.relation ? ' (' + d.relation + ')' : '') + ' · 보험수익자도 같은 분으로 기재됩니다.';
    }
    renderContractorSuggest();
    renderPartyLine();
    syncRecipientFields('soft');
    if (state.step === 6) renderSummary();
  }

  /* 4단계 서명 화면의 당사자 줄 */
  function renderPartyLine() {
    const box = $('#partyLine');
    const same = !!state.opts.contractorSame;
    const cust = currentCustomer();
    const d = contractorData();
    if (box) {
      const who = same ? (cust ? cust.name + ' (본인)' : '—') : (d.name || '계약자 미입력');
      box.innerHTML = '<span>계약자 · 수익자</span><b>' + esc(who) + '</b>' +
        (!same && d.relation ? '<span>(' + esc(d.relation) + ')</span>' : '') +
        '<button type="button" class="party-edit" data-act="edit-party">2단계에서 변경</button>';
    }
    const l1 = $('#signLabel1');
    if (l1) l1.textContent = same ? '피보험자 서명' : '피보험자 서명 (미성년자면 비워 두셔도 됩니다)';
    const bx = $('#beneficiaryBox');
    if (bx) bx.classList.toggle('hidden', same);
    const sub = $('#signSub');
    if (sub) sub.textContent = same
      ? '손가락 또는 마우스로 서명하면 청구서 서명란에 그대로 찍힙니다.'
      : '피보험자와 계약자(법정대리인·수익자) 서명을 각각 받습니다.';
  }

  /* ---------------- 청구 이력 ---------------- */
  function sortedClaims() {
    return state.claimLog.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  }
  /* 청구 진행상태 — 모르는 값('발행완료'·빈 값)은 '접수완료'로 읽는다 (v1.9.0) */
  function normStatus(v) {
    const s = String(v || '').trim();
    return CLAIM_STATUS.indexOf(s) >= 0 ? s : '접수완료';
  }
  function claimStatusOf(cl) { return normStatus(cl && cl.status); }
  function statusClass(v) { return STATUS_CLASS[normStatus(v)] || 'st-received'; }
  function padNum(n) { return n < 10 ? '0' + n : String(n); }
  /* ISO 시각을 한국 시간 기준 'YYYY-MM-DD'로 (날짜 표시와 '이번 달' 필터가 어긋나지 않게) */
  function dayKey(iso) {
    const s = String(iso || '');
    if (!s) return '';
    const nk = normalizeDateKR(s);        // 영문 요일·표준시가 붙은 값도 날짜로 읽는다 (v1.12.8)
    if (nk) return nk;
    const t = Date.parse(s);
    if (!isNaN(t)) {
      const d = new Date(t + 9 * 3600 * 1000);   // Asia/Seoul (UTC+9)
      return d.getUTCFullYear() + '-' + padNum(d.getUTCMonth() + 1) + '-' + padNum(d.getUTCDate());
    }
    const m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    return m ? m[1] + '-' + padNum(Number(m[2])) + '-' + padNum(Number(m[3])) : '';
  }
  function isThisMonth(iso) {
    const k = dayKey(iso);
    return !!k && k.slice(0, 7) === dayKey(new Date().toISOString()).slice(0, 7);
  }
  function fmtDay(iso) {
    const k = dayKey(iso);
    return k ? k.replace(/-/g, '.') : '—';
  }
  /* 통합 검색 — 고객명·계약자·보험사·진단명·사고내용·병원·진행 메모·연락처 */
  function claimMatches(cl, q) {
    const ql = q.toLowerCase();
    const hay = [
      cl.customerName, cl.contractorName, cl.insurer, cl.diagnosis, cl.detail,
      cl.hospital, cl.place, cl.progressMemo, cl.treatType, cl.accidentType,
      claimCoverageText(cl), claimKindText(cl), cl.fileName
    ].filter(Boolean).join(' ').toLowerCase();
    if (hay.indexOf(ql) >= 0) return true;
    const qd = digitsOnly(q);
    if (qd.length >= 2) {
      const c = state.customers.find((x) => x.id === cl.customerId);
      if (c && digitsOnly(c.phone).indexOf(qd) >= 0) return true;
    }
    return false;
  }
  function latestClaimOf(customerId) {
    return sortedClaims().find((c) => c.customerId === customerId) || null;
  }
  function claimCoverageText(cl) {
    const cov = Array.isArray(cl.coverage) ? cl.coverage
      : (cl.coverage ? String(cl.coverage).split(/\s*,\s*/) : []);
    return cov.filter(Boolean).map((v) => CHIP_LABEL[v] || v).join(', ');
  }
  function claimKindText(cl) {
    const v = cl.claimKind || '';
    if (!v) return '';
    if (v === '추가') return '동일사고 추가';
    if (v === '최초' || v === '신규') return '최초 청구';
    return v;
  }
  function recentCustomerIds() {
    const seen = {};
    const ids = [];
    sortedClaims().forEach((cl) => {
      if (!cl.customerId || seen[cl.customerId]) return;
      if (!state.customers.some((c) => c.id === cl.customerId)) return;
      seen[cl.customerId] = true;
      ids.push(cl.customerId);
    });
    return ids;
  }
  function newClaimId() {
    return 'cl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function mergeClaim(local, remote) {
    const out = Object.assign({}, local);
    Object.keys(remote).forEach((k) => {
      const v = remote[k];
      if (v === '' || v === null || v === undefined) return;
      if (Array.isArray(v) && !v.length) return;
      out[k] = v;
    });
    return out;
  }

  /* 발행 직후 청구 이력 자동 저장 (localStorage + 연결 시 시트) */
  function recordClaim(out, tplArg) {
    const tpl = tplArg || state.template;
    const cust = currentCustomer();
    if (!tpl || !cust) return null;
    const cov = state.claims.claimCoverage;
    const rec = {
      id: newClaimId(),
      at: new Date().toISOString(),
      insurerId: tpl.id,
      insurer: tpl.insurer,
      customerId: cust.id,
      customerName: cust.name,
      accidentDate: normDateKeep($('#fAccidentDate').value),
      accidentTime: $('#fAccidentTime').value || '',
      claimKind: state.claims.claimKind || '',
      accidentType: state.claims.accidentType || '',
      treatType: state.claims.treatType || '',
      coverage: Array.isArray(cov) ? cov.slice() : (cov ? [cov] : []),
      diagnosis: $('#fDiagnosis').value.trim(),
      hospital: $('#fHospital').value.trim(),
      place: $('#fPlace').value.trim(),
      detail: $('#fDetail').value.trim(),
      bank: $('#fBank').value.trim(),
      holder: $('#fHolder').value.trim(),
      account: $('#fAccount').value.trim(),
      accountMode: state.opts.accountMode,
      recipient: (state.opts.recipient || []).slice(),
      recipientName: $('#fRecipientName').value.trim(),
      recipientPhone: $('#fRecipientPhone') ? $('#fRecipientPhone').value.trim() : '',
      recipientRelation: $('#fRecipientRelation').value.trim(),
      notify: (state.opts.notify || []).slice(),
      include: Object.assign({}, state.opts.include),
      contractorSame: state.opts.contractorSame !== false,
      contractorName: state.opts.contractorSame !== false ? '' : contractorData().name,
      contractorRelation: state.opts.contractorSame !== false ? '' : contractorData().relation,
      beneficiarySame: state.opts.contractorSame !== false,
      beneficiaryName: state.opts.contractorSame !== false ? cust.name : (contractorData().name || cust.name),
      fileName: out.name,
      pageCount: out.pages,
      pdfSize: out.bytes,
      url: '',
      status: '접수완료',          // v1.9.0: 발행하면 '접수완료'에서 시작
      statusAt: new Date().toISOString(),
      progressMemo: '',
      sheetStatusPending: false,
      source: 'local'
    };
    state.lastClaimId = rec.id;
    state.claimLog.unshift(rec);
    store.saveClaims();
    if (state.hist.open) renderHistory();
    return rec;
  }
  function openHistory(customerId) {
    state.hist.customerId = customerId || null;
    state.hist.q = '';
    state.hist.status = '';
    state.hist.open = true;
    const inp = $('#histSearch');
    if (inp) inp.value = '';
    $('#historyModal').classList.remove('hidden');
    renderHistory();
    syncPendingClaimStatus();   // 지난번에 시트로 못 보낸 상태·메모가 있으면 조용히 다시 시도
  }
  function closeHistory() {
    state.hist.open = false;
    $('#historyModal').classList.add('hidden');
  }

  /* 진행상태 대시보드 — 목록과 같은 기준(고객·숨김)을 쓴다 */
  function historyBase() {
    let list = sortedClaims();
    if (state.histHidden.length) list = list.filter((cl) => state.histHidden.indexOf(cl.id) < 0);
    const cust = state.hist.customerId
      ? state.customers.find((c) => c.id === state.hist.customerId) : null;
    if (cust) list = list.filter((cl) => cl.customerId === cust.id);
    return { list: list, cust: cust };
  }

  function renderHistoryDash(base) {
    // 머리 숫자는 기간 필터와 상관없이 항상 '이번 달' 기준
    const month = base.list.filter((cl) => isThisMonth(cl.at));
    const monthDone = month.filter((cl) => claimStatusOf(cl) === '지급완료').length;
    const total = $('#histMonthTotal');
    if (total) total.textContent = String(month.length);
    const sub = $('#histMonthSub');
    if (sub) {
      sub.textContent = month.length
        ? '지급완료 ' + monthDone + ' · 진행 중 ' + (month.length - monthDone)
        : '이번 달 청구 없음';
    }
    $$('#histPeriod [data-period]').forEach((b) => {
      b.classList.toggle('on', (b.dataset.period || 'all') === state.hist.period);
    });

    const scoped = state.hist.period === 'month'
      ? base.list.filter((cl) => isThisMonth(cl.at))
      : base.list;
    const counts = { '': scoped.length };
    CLAIM_STATUS.forEach((s) => { counts[s] = 0; });
    scoped.forEach((cl) => { const s = claimStatusOf(cl); counts[s] = (counts[s] || 0) + 1; });

    const out = ['<button type="button" class="hist-chip all' + (state.hist.status === '' ? ' is-on' : '') +
      '" data-chip="">전체<b>' + counts[''] + '</b></button>'];
    CLAIM_STATUS.forEach((s) => {
      out.push('<button type="button" class="hist-chip ' + STATUS_CLASS[s] +
        (state.hist.status === s ? ' is-on' : '') + '" data-chip="' + s + '">' + s +
        '<b>' + (counts[s] || 0) + '</b></button>');
    });
    const chips = $('#histStatusChips');
    if (chips) chips.innerHTML = out.join('');
    return scoped;
  }

  function renderHistory() {
    const box = $('#historyList');
    if (!box) return;
    const base = historyBase();
    const cust = base.cust;
    const bar = $('#histCustomerBar');

    if (cust) {
      bar.classList.remove('hidden');
      $('#histCustomerName').textContent = cust.name + ' · ' + (cust.phone || '연락처 없음');
    } else {
      bar.classList.add('hidden');
    }

    const scoped = renderHistoryDash(base);

    const q = (state.hist.q || '').trim();
    let list = scoped;
    if (state.hist.status) list = list.filter((cl) => claimStatusOf(cl) === state.hist.status);
    if (q) list = list.filter((cl) => claimMatches(cl, q));

    const count = $('#histCount');
    if (count) {
      if (q) {
        count.textContent = '검색 결과 ' + list.length + '건';
      } else if (state.hist.status || state.hist.period === 'month') {
        count.textContent = [
          state.hist.period === 'month' ? '이번 달' : '',
          state.hist.status || ''
        ].filter(Boolean).join(' · ') + ' 청구 ' + list.length + '건';
      } else if (cust) {
        count.textContent = '청구 이력 ' + list.length + '건';
      } else {
        count.textContent = '최근 청구 이력 ' + list.length + '건 · 총 고객 ' + state.customers.length + '명';
      }
    }
    // '이 기기 기록 비우기' — 이 기기에 저장된 이력이 없으면 감춘다
    const clearBtn = $('#histClearLocal');
    if (clearBtn) {
      const localN = state.claimLog.length;
      clearBtn.classList.toggle('hidden', localN === 0);
      clearBtn.textContent = '이 기기 기록 비우기' + (localN ? ' (' + localN + ')' : '');
    }

    box.innerHTML = '';
    if (!list.length) {
      const msg = !state.claimLog.length
        ? '아직 청구 이력이 없습니다.<br>청구서를 발행하면 자동으로 쌓입니다.'
        : (q ? '검색 결과가 없습니다.<br>고객명 · 보험사 · 진단명 · 메모로 다시 찾아보세요.'
          : (state.hist.status
            ? '‘' + esc(state.hist.status) + '’ 상태의 청구가 없습니다.'
            : '해당 조건의 청구 이력이 없습니다.'));
      box.innerHTML = '<div class="empty-state">' + msg + '</div>';
      return;
    }
    list.slice(0, 100).forEach((cl) => {
      const item = document.createElement('div');
      const st = claimStatusOf(cl);
      item.className = 'hist-item ' + STATUS_CLASS[st];
      const cov = claimCoverageText(cl);
      const kind = claimKindText(cl);
      const link = cl.url
        ? '<a class="btn btn-sm btn-ghost" href="' + esc(cl.url) + '" target="_blank" rel="noopener">PDF 열기</a>'
        : '<span class="hist-nolink">PDF 링크 없음</span>';
      const pills = CLAIM_STATUS.map((s) =>
        '<button type="button" class="st-pill ' + STATUS_CLASS[s] + (s === st ? ' is-on' : '') +
        '" data-act="status" data-id="' + esc(cl.id) + '" data-status="' + s + '"' +
        ' aria-pressed="' + (s === st ? 'true' : 'false') + '">' + s + '</button>'
      ).join('');
      item.innerHTML =
        '<div class="hist-top">' +
          '<strong>' + esc(fmtDay(cl.at)) + '</strong>' +
          '<span class="hist-ins">' + esc(cl.insurer || '보험사 미상') + '</span>' +
          (kind ? '<span class="hist-badge">' + esc(kind) + '</span>' : '') +
          (!cl.url ? '<span class="hist-badge local">이 기기</span>' : '') +
          '<button class="hist-del" data-act="del" data-id="' + esc(cl.id) +
            '" title="이 청구 이력 삭제" aria-label="이 청구 이력 삭제">🗑</button>' +
        '</div>' +
        '<div class="hist-cust">' + esc(cl.customerName || '고객 미상') +
          (cl.contractorName ? ' · 계약자 ' + esc(cl.contractorName) : '') + '</div>' +
        '<div class="hist-diag">' + esc(cl.diagnosis || '진단명 없음') + '</div>' +
        '<div class="hist-meta">' +
          '사고일 ' + esc(fmtDay(cl.accidentDate)) +
          (cov ? ' · ' + esc(cov) : '') +
          (cl.hospital ? ' · ' + esc(cl.hospital) : '') +
          (cl.pageCount ? ' · ' + esc(String(cl.pageCount)) + 'p' : '') +
        '</div>' +
        '<div class="hist-status" role="group" aria-label="진행상태">' + pills + '</div>' +
        '<div class="hist-memo-row">' +
          '<span class="hist-memo-ico" aria-hidden="true">💬</span>' +
          '<input type="text" class="hist-memo-input" data-id="' + esc(cl.id) + '" maxlength="120"' +
            ' value="' + esc(cl.progressMemo || '') + '"' +
            ' placeholder="진행 메모 — 예: 추가 진단서 요청함, 12/8 입금 확인" autocomplete="off" />' +
        '</div>' +
        '<div class="hist-actions">' + link +
          '<button class="btn btn-sm btn-primary" data-act="reclaim" data-id="' + esc(cl.id) + '">이 내용으로 재청구</button>' +
        '</div>';
      item.addEventListener('click', (ev) => {
        const delBtn = ev.target.closest('[data-act="del"]');
        if (delBtn) { ev.stopPropagation(); deleteClaim(delBtn.dataset.id); return; }
        const stBtn = ev.target.closest('[data-act="status"]');
        if (stBtn) { ev.stopPropagation(); setClaimStatus(stBtn.dataset.id, stBtn.dataset.status); return; }
        const btn = ev.target.closest('[data-act="reclaim"]');
        if (btn) reclaim(btn.dataset.id);
      });
      const memoInp = item.querySelector('.hist-memo-input');
      if (memoInp) {
        let timer = null;
        memoInp.addEventListener('input', () => {
          clearTimeout(timer);
          timer = setTimeout(() => { saveClaimMemo(memoInp.dataset.id, memoInp.value); }, 600);
        });
        memoInp.addEventListener('change', () => {
          clearTimeout(timer);
          saveClaimMemo(memoInp.dataset.id, memoInp.value);
        });
        memoInp.addEventListener('blur', () => {
          clearTimeout(timer);
          saveClaimMemo(memoInp.dataset.id, memoInp.value);
        });
        memoInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); memoInp.blur(); }
        });
      }
      box.appendChild(item);
    });
  }

  /* 진행상태 변경 — 한 번 누르면 그 자리에서 저장하고 요약 숫자도 다시 센다 (v1.9.0) */
  function setClaimStatus(id, status) {
    const rec = state.claimLog.find((c) => c.id === id);
    if (!rec) return;
    const next = normStatus(status);
    const prev = claimStatusOf(rec);
    if (prev === next) return;
    rec.status = next;
    rec.statusAt = new Date().toISOString();
    store.saveClaims();
    pushClaimStatusToSheet(rec);
    renderHistory();
    renderCustomers();   // 고객 카드의 최근 청구 상태도 맞춘다
    toast('진행상태를 ‘' + next + '’(으)로 바꿨습니다.', 1800);
  }

  /* 진행 메모 — 입력하는 동안은 화면만 고치고, 멈추면 저장한다 (v1.9.0) */
  function saveClaimMemo(id, value) {
    const rec = state.claimLog.find((c) => c.id === id);
    if (!rec) return;
    const v = String(value || '').trim();
    if ((rec.progressMemo || '') === v) return;
    rec.progressMemo = v;
    rec.memoAt = new Date().toISOString();
    store.saveClaims();
    pushClaimStatusToSheet(rec);
  }

  /* 상태·메모를 구글 시트 청구이력 행에도 반영한다 (v1.12.7)
     · 시트가 연결돼 있고 그 청구가 이미 시트에 기록된 경우에만 시도
     · 진행상태·진행메모도 암호화 대상이라, 예전 updateClaimStatus_(평문 기록) 대신
       그 행의 암호문을 다시 만들어 encryptAll 로 덮어쓴다 (Apps Script 재배포 불필요)
     · 잠금 상태에서는 암호문을 만들 수 없으니 로컬만 고치고 나중에 다시 시도한다 */
  async function loadSheetHistoryRows(limit) {
    const res = await api.history(limit || 300);
    if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
    state.sheet.history = (res.history || []).map(normSheetHistory);
    state.sheet.historyAt = Date.now();
    return state.sheet.history;
  }

  /* 이 청구가 기록된 시트 청구이력 행을 찾는다 (행 번호 → 등록시각 → 이름·날짜·보험사 순) */
  async function findSheetHistoryRow(rec) {
    if (!rec) return null;
    const rowNo = Number(rec.sheetRow) || 0;
    const enc = String(rec.sheetEnc || '').trim();
    if (rowNo >= 2 && enc) {
      const p = decSheetData(enc);
      if (p && Number(p.v) === ENC_SCHEME) {          // 이 기기에 기억한 암호문이 지금 기준과 같다
        return {
          row: rowNo, name: rec.customerName || '', rrn: '', insurer: p.insurer || '',
          treatType: p.treatType || '', accidentDate: normDateKeep(p.accidentDate),
          hospital: p.hospital || '', diagnosis: p.diagnosis || '', memo: p.memo || '',
          status: p.status || '', statusMemo: p.statusMemo || '', enc: enc,
          savedAt: rec.sheetStamp || ''
        };
      }
    }
    const list = await loadSheetHistoryRows(300);
    const name = String(rec.customerName || '').trim();
    const stamp = String(rec.sheetStamp || '').trim();
    const day = stamp ? stamp.slice(0, 10) : dayKey(rec.at);
    if (rowNo >= 2) {
      const hit = list.find((h) => h.row === rowNo && (!name || String(h.name || '').trim() === name));
      if (hit) return hit;
    }
    if (stamp) {
      const hit = list.find((h) => String(h.savedAt || '') === stamp && (!name || String(h.name || '').trim() === name));
      if (hit) return hit;
    }
    let cands = name ? list.filter((h) => String(h.name || '').trim() === name) : [];
    if (cands.length > 1) {
      const sameDay = cands.filter((h) => String(h.savedAt || '').slice(0, 10) === day);
      if (sameDay.length) cands = sameDay;
    }
    if (cands.length > 1 && rec.insurer) {
      const withIns = cands.filter((h) => String(h.insurer || '') === String(rec.insurer));
      if (withIns.length) cands = withIns;
    }
    return cands.length ? cands[0] : null;
  }

  async function pushClaimStatusToSheet(rec) {
    if (!rec || !sheetConnected() || rec.source === 'sheet') return false;
    if (!rec.sheetSaved) return false;           // 아직 시트에 없는 청구는 발행 때 함께 기록된다
    if (!isUnlocked()) { rec.sheetStatusPending = true; return false; }
    try {
      const row = await findSheetHistoryRow(rec);
      if (!row) { rec.sheetStatusPending = true; store.saveClaims(); return false; }
      // 다른 마스터 비밀번호로 만든 암호문이면 건드리지 않는다 (그 행의 원문이 사라진다)
      if (row.enc && !decSheetData(row.enc)) { rec.sheetStatusPending = true; store.saveClaims(); return false; }
      const e = historyEncryptionOf(row, null, {
        status: claimStatusOf(rec), statusMemo: rec.progressMemo || ''
      });
      if (!e.enc) { rec.sheetStatusPending = true; store.saveClaims(); return false; }
      // 진행상태·진행메모 칸은 🔒 로 가리고 원문은 암호문에만 담는다
      const res = await api.encryptAll({
        history: [{ row: row.row, values: { '진행상태': e.values['진행상태'], '진행메모': e.values['진행메모'] }, enc: e.enc }]
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
      rec.sheetRow = row.row;
      rec.sheetEnc = e.enc;
      rec.sheetStatusPending = false;
      store.saveClaims();
      return true;
    } catch (e) {
      rec.sheetStatusPending = true;
      store.saveClaims();
      return false;
    }
  }

  /* 이전에 시트에 못 올린 상태·메모가 있으면 이력창을 열 때 한 번씩 다시 시도한다 */
  let statusSyncBusy = false;
  async function syncPendingClaimStatus() {
    if (statusSyncBusy || !sheetConnected() || !isUnlocked()) return;
    const pend = state.claimLog.filter((c) => c.sheetStatusPending && c.sheetSaved).slice(0, 3);
    if (!pend.length) return;
    statusSyncBusy = true;
    try {
      for (let i = 0; i < pend.length; i++) {
        await pushClaimStatusToSheet(pend[i]);
      }
    } finally {
      statusSyncBusy = false;
    }
  }

  /* ---------------- 청구 이력 삭제 · 비우기 (v1.8.3) ----------------
     이 기기(state.claimLog) 기록은 그 자리에서 지우고,
     구글 시트에서 온 기록은 시트 원본을 건드리지 않고 화면에서만 감춘다. */
  async function deleteClaim(id) {
    const i = state.claimLog.findIndex((c) => c.id === id);
    const rec = i >= 0 ? state.claimLog[i] : null;

    if (!rec) {
      // 이 기기에 없는 이력(시트 배지 등) → 프런트 숨김 목록에 넣어 화면에서만 감춘다
      if (state.histHidden.indexOf(id) < 0) {
        state.histHidden.push(id);
        store.saveHistHidden();
        renderHistory();
      }
      toast('화면에서 감췄습니다. 시트 원본은 구글 시트에서 직접 지우세요.', 3000);
      return;
    }

    const label = [fmtDay(rec.at), rec.insurer || '보험사 미상', rec.customerName || '고객 미상'].join(' · ');
    const ok = await askConfirm(
      label + '\n이 청구 이력을 지울까요? 되돌릴 수 없습니다.' +
      (rec.sheetSaved ? '\n(구글 시트에 저장된 기록은 그대로 남습니다.)' : ''),
      { title: '청구 이력 삭제', okText: '삭제', cancelText: '취소', danger: true });
    if (!ok) return;

    // 확인창이 떠 있는 동안 목록이 바뀌었을 수 있으니 다시 찾아 지운다
    const at = state.claimLog.findIndex((c) => c.id === id);
    if (at < 0) { renderHistory(); return; }
    const target = state.claimLog[at];
    const fromSheet = target.source === 'sheet';

    if (fromSheet) {
      if (state.histHidden.indexOf(id) < 0) state.histHidden.push(id);
      store.saveHistHidden();
    } else {
      state.claimLog.splice(at, 1);
      store.saveClaims();
    }
    if (state.lastClaimId === id) state.lastClaimId = null;
    renderHistory();
    renderCustomers();   // 고객 카드의 '최근 청구' 줄도 맞춘다
    toast(fromSheet
      ? '화면에서 감췄습니다. 시트 원본은 구글 시트에서 직접 지우세요.'
      : (target.sheetSaved
        ? '이 기기에서 삭제했습니다. 구글 시트 기록은 그대로입니다.'
        : '청구 이력을 삭제했습니다.'), 3000);
  }

  async function clearLocalHistory() {
    const n = state.claimLog.length;
    if (!n) { toast('이 기기에 저장된 청구 이력이 없습니다.'); return; }
    const sheetN = state.claimLog.filter((c) => c.sheetSaved).length;
    const ok = await askConfirm(
      '이 기기에 저장된 청구 이력 ' + n + '건을 모두 지울까요?\n' +
      '고객 정보 ' + state.customers.length + '명은 그대로 남습니다.' +
      (sheetN ? '\n(구글 시트에 저장된 ' + sheetN + '건도 그대로 남습니다.)' : ''),
      { title: '이 기기 기록 비우기', okText: '모두 지우기', cancelText: '취소', danger: true });
    if (!ok) return;

    state.claimLog = [];
    state.lastClaimId = null;
    store.saveClaims();
    renderHistory();
    renderCustomers();   // 고객 카드의 '최근 청구' 줄도 지운다 (고객 정보 자체는 그대로)
    toast('이 기기 청구 이력 ' + n + '건을 비웠습니다. 고객 정보는 그대로입니다.', 3000);
  }

  /* 기존 청구 내용을 3단계 입력폼에 자동으로 채우기 */
  function reclaim(id) {
    const rec = state.claimLog.find((c) => c.id === id);
    if (!rec) { toast('청구 이력을 찾지 못했습니다.'); return; }
    const cust = state.customers.find((c) => c.id === rec.customerId)
      || state.customers.find((c) => c.name === rec.customerName);
    if (!cust) { toast('고객 정보가 없습니다. 2단계에서 고객을 먼저 등록하세요.', 3000); return; }
    const tpl = state.templates.find((t) => t.id === rec.insurerId)
      || state.templates.find((t) => t.insurer === rec.insurer);
    if (!tpl) { toast((rec.insurer || '해당') + ' 양식이 없습니다.'); return; }

    state.template = tpl;
    state.selectedIds = [tpl.id];
    state.selectedId = cust.id;
    clearResults();

    const checks = tpl.checks || {};
    const pickOne = (group, val) => (val && checks[group]) ? resolveCheckValue(tpl, group, val) : null;
    const cov = (Array.isArray(rec.coverage) ? rec.coverage : String(rec.coverage || '').split(/\s*,\s*/))
      .map((v) => resolveCheckValue(tpl, 'claimCoverage', v))
      .filter((v) => v && checks.claimCoverage && checks.claimCoverage[v]);
    // 재청구는 같은 사고의 추가 청구가 기본
    const nextKind = (checks.claimKind && checks.claimKind['추가']) ? '추가'
      : (checks.claimKind ? Object.keys(checks.claimKind)[0] : null);
    state.claims = {
      accidentType: pickOne('accidentType', rec.accidentType),
      claimKind: nextKind,
      treatType: pickOne('treatType', rec.treatType),
      claimCoverage: cov
    };

    prefillFromCustomer(cust);
    $('#fAccidentDate').value = normalizeDateKR(rec.accidentDate) || todayISO();
    $('#fAccidentTime').value = rec.accidentTime || '';
    $('#fDiagnosis').value = rec.diagnosis || '';
    $('#fHospital').value = rec.hospital || '';
    $('#fPlace').value = rec.place || '';
    $('#fDetail').value = rec.detail || '';
    $('#fBank').value = rec.bank || cust.bank || '';
    $('#fHolder').value = rec.holder || cust.holder || cust.name || '';
    $('#fAccount').value = rec.account || cust.account || '';
    $('#fWriteDate').value = todayISO();

    state.opts.accountMode = rec.accountMode === 'auto' ? 'auto' : 'direct';
    if (Array.isArray(rec.recipient) && rec.recipient.length) state.opts.recipient = rec.recipient.slice();
    if (rec.include && typeof rec.include === 'object') {
      const inc = { company: false, dept: false, job: false, address: false };
      Object.keys(inc).forEach((k) => { inc[k] = !!rec.include[k]; });
      state.opts.include = inc;
    }
    const sameParty = (rec.contractorSame !== undefined) ? rec.contractorSame !== false : rec.beneficiarySame !== false;
    state.opts.contractorSame = sameParty;
    state.contractorFor = cust.id;
    const rcName = rec.contractorName || (sameParty ? '' : (rec.beneficiaryName || ''));
    state.contractor = { name: sameParty ? '' : rcName, rrn: '', relation: sameParty ? '' : (rec.contractorRelation || ''), phone: '', bank: '', account: '', holder: '' };
    if ($('#fContractorName')) $('#fContractorName').value = sameParty ? '' : rcName;
    if ($('#fContractorRrn')) $('#fContractorRrn').value = '';
    setContractorRelation(sameParty ? '' : (rec.contractorRelation || ''));
    renderContractorUI();
    $('#fRecipientName').value = rec.recipientName || '';
    if ($('#fRecipientPhone')) $('#fRecipientPhone').value = rec.recipientPhone || '';
    $('#fRecipientRelation').value = rec.recipientRelation || '';
    if (Array.isArray(rec.notify) && rec.notify.length) state.opts.notify = rec.notify.slice();
    renderRecipient();
    renderNotify();
    state.recipientAuto = { name: $('#fRecipientName').value.trim(), phone: ($('#fRecipientPhone') || {}).value || '' };

    // 서명·첨부·발행 결과는 새로 받는다
    state.signature = null;
    state.signature2 = null;
    state.attachments.forEach((a) => { if (a.thumbUrl) URL.revokeObjectURL(a.thumbUrl); });
    state.attachments = [];
    state.pdfBlob = null;
    state.pdfName = '';
    state.result = null;
    state.lastClaimId = null;
    resetDocCheck();
    pad.clear();
    pad2.clear();
    renderAttachments();
    if ($('#resultBox')) $('#resultBox').classList.add('hidden');

    renderInsurers();
    renderChips();
    renderCustomerLine();
    initOptionsUI();
    renderRecipient();
    setAccountMode(state.opts.accountMode);
    updateNextState();
    closeHistory();
    go(3);
    toast('기존 청구 내용을 불러왔습니다. 날짜·영수증·서명만 새로 넣고 발행하세요.', 3400);
  }

  /* ---------------- 고객 편집 ---------------- */
  let editing = null;
  function openCustomerModal(c) {
    editing = c || null;
    $('#custModalTitle').textContent = c ? '고객 수정' : '고객 등록';
    $('#cName').value = c ? c.name : '';
    $('#cPhone').value = c ? c.phone || '' : '';
    $('#cRrn').value = c && isUnlocked() ? prettyRrn(rrnOf(c)) : '';
    $('#cRrn').placeholder = c ? '변경할 때만 입력' : '800101-1234567';
    $('#cAddress').value = c ? c.address || '' : '';
    $('#cEmail').value = c ? c.email || '' : '';
    $('#cCompany').value = c ? c.company || '' : '';
    $('#cJob').value = c ? [c.dept, c.job].filter(Boolean).join(' / ') : '';
    $('#cFamilyHead').value = c ? c.familyHead || '' : '';
    $('#cBank').value = c ? c.bank || '' : '';
    $('#cHolder').value = c ? c.holder || '' : '';
    $('#cAccount').value = c ? c.account || '' : '';
    $('#custDelete').classList.toggle('hidden', !c);
    $('#custError').textContent = '';
    $('#customerModal').classList.remove('hidden');
  }

  async function saveCustomer() {
    const name = $('#cName').value.trim();
    const rrn = digitsOnly($('#cRrn').value);
    if (!name) { $('#custError').textContent = '이름을 입력하세요.'; return; }
    if (!editing && !isUnlocked()) { $('#custError').textContent = '주민번호 암호화를 위해 잠금 해제가 필요합니다.'; return; }
    if (!editing && rrn.length !== 13) { $('#custError').textContent = '주민번호 13자리를 입력하세요.'; return; }
    if (editing && rrn && rrn.length !== 13) { $('#custError').textContent = '주민번호는 13자리여야 합니다.'; return; }

    // 신규 등록인데 같은 이름의 고객이 있으면 먼저 확인받는다 (v1.10)
    if (!editing) {
      const dups = sameNameCustomers(name);
      if (dups.length) {
        const lines = dups.slice(0, 5).map(customerSummaryLine).join('\n');
        const ok = await askConfirm(
          '같은 이름의 고객이 이미 있습니다. 동명이인(별도 고객)으로 새로 등록할까요?\n\n' + lines +
          (dups.length > 5 ? '\n· 외 ' + (dups.length - 5) + '명' : ''),
          { title: '동명이인 확인', okText: '새로 등록', cancelText: '취소' }
        );
        if (!ok) {
          $('#custError').textContent = '등록을 취소했습니다. 기존 고객을 고치려면 카드의 ✏를 누르세요.';
          return;
        }
      }
    }

    const jobParts = $('#cJob').value.split('/').map((s) => s.trim());
    const payload = {
      id: editing ? editing.id : store.nextId(),
      name: name,
      phone: $('#cPhone').value.trim(),
      familyHead: ($('#cFamilyHead') ? $('#cFamilyHead').value.trim() : ''),
      address: $('#cAddress').value.trim(),
      email: $('#cEmail').value.trim(),
      company: $('#cCompany').value.trim(),
      dept: jobParts[0] || '',
      job: jobParts[1] || '',
      bank: $('#cBank').value.trim(),
      holder: $('#cHolder').value.trim(),
      account: $('#cAccount').value.trim(),
      updatedAt: new Date().toISOString()
    };
    if (rrn) payload.rrnEnc = crypt.enc(rrn, state.master);
    else if (editing) payload.rrnEnc = editing.rrnEnc;

    const idx = state.customers.findIndex((x) => x.id === payload.id);
    if (idx >= 0) state.customers[idx] = Object.assign({}, state.customers[idx], payload);
    else state.customers.unshift(payload);

    // v1.12.0 — 구글 시트에는 마스킹 표시값 + AES-256 암호문만 보낸다 (원문은 나가지 않는다)
    const plainForSheet = {
      rrn: isUnlocked() ? (rrn || digitsOnly(rrnOf(editing))) : '',
      phone: payload.phone,
      address: payload.address,
      job: [payload.dept, payload.job].filter(Boolean).join(' / '),
      bank: payload.bank,
      account: payload.account,
      memo: (editing && editing.memo) || '',
      familyHead: payload.familyHead
    };
    const sheetPayload = sheetConnected() ? Object.assign({
      action: 'saveCustomer',
      name: payload.name,
      familyHead: payload.familyHead,
      row: (editing && editing.sheetRow) || sheetRowForCustomer(payload.name, plainForSheet.rrn, plainForSheet.phone)
    }, maskedSheetFields(plainForSheet), {
      encPayload: encSheetData(plainForSheet),
      keyHash: sheetKeyHash(plainForSheet.rrn, plainForSheet.phone)
    }) : null;

    store.saveCustomers();
    $('#customerModal').classList.add('hidden');
    renderCustomers();

    if (!sheetPayload) {
      toast(editing ? '수정했습니다.' : '고객을 등록했습니다.');
      return;
    }
    // 암호문을 만들 수 없는 잠금 상태에서는 시트에 쓰지 않는다 — 평문을 보내지 않기 위해서다
    if (!isUnlocked()) {
      toast('이 기기에 ' + (editing ? '수정' : '등록') +
        '했습니다. 시트 저장은 잠금을 풀고 다시 저장하면 됩니다 (개인정보 암호화).', 4600);
      return;
    }

    if (!(await ensureSheetVersion())) {
      toast(sheetOldScriptMsg(), 6000);
      return;
    }
    const doneMsg = (editing ? '수정' : '등록') + '하고 구글 시트에도 반영했습니다.';
    toast('☁️ 구글 시트에 저장하는 중…', 8000);
    try {
      const res = await api.post(sheetPayload);
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
      // 다음 수정에서 같은 행을 바로 찾을 수 있게 행 번호를 기억해 둔다
      if (res.customer && res.customer.row) {
        const rec = state.customers.find((x) => x.id === payload.id);
        if (rec) { rec.sheetRow = res.customer.row; store.saveCustomers(); }
      }
      updateSheetCustomerCache(payload.name, plainForSheet);
      const created = res.customer && res.customer.status === 'created';
      toast(doneMsg + (created ? ' (고객정보 새로 추가)' : ' (고객정보 갱신)') + ' · 🔒 암호화', 3200);
    } catch (e) {
      // 로컬 저장은 이미 끝났으니 되돌리지 않고, 시트 반영 실패만 알린다
      toast('이 기기에는 ' + (editing ? '수정' : '등록') + '했습니다. 구글 시트 반영은 실패했습니다 — ' +
            (e && e.message ? e.message : e), 4200);
    }
  }

  /* 고객 등록·수정 뒤 state.sheet.customers 캐시도 같은 내용으로 맞춘다 (v1.10.1 · v1.12.0 원문 기준).
     이미 시트 목록을 불러온 적이 있을 때만 손댄다 — 불러오기 전에 한 줄만 끼워 넣으면
     목록이 불완전한 채로 굳어 버린다. */
  function updateSheetCustomerCache(name, plain) {
    if (!state.sheet.loadedAt || !Array.isArray(state.sheet.customers)) return;
    const key = nameKey(name);
    const rrnD = digitsOnly(plain.rrn || '');
    const phD = digitsOnly(plain.phone || '');
    const same = (c) => nameKey(c.name) === key && (
      (rrnD && digitsOnly(c.rrn) === rrnD) || (!rrnD && phD && digitsOnly(c.phone) === phD)
    );
    let hit = state.sheet.customers.find(same) || null;
    if (!hit && phD) {
      hit = state.sheet.customers.find((c) => nameKey(c.name) === key && digitsOnly(c.phone) === phD) || null;
    }
    const rec = Object.assign({}, hit || {}, { name: name, updatedAt: new Date().toISOString() });
    ['phone', 'address', 'familyHead', 'job', 'bank', 'account', 'memo'].forEach((k) => {
      if (String(plain[k] || '').trim()) rec[k] = plain[k];
      else if (rec[k] == null) rec[k] = '';
    });
    if (rrnD) rec.rrn = rrnD;
    rec.locked = false;
    rec.plain = false;
    if (hit) Object.assign(hit, rec);
    else state.sheet.customers.push(rec);
  }

  async function deleteCustomer() {
    if (!editing) return;
    const ok = await askConfirm('이 고객을 삭제할까요? 되돌릴 수 없습니다.', {
      title: '고객 삭제', okText: '삭제', danger: true
    });
    if (!ok) return;
    state.customers = state.customers.filter((c) => c.id !== editing.id);
    if (state.selectedId === editing.id) state.selectedId = null;
    store.saveCustomers();
    $('#customerModal').classList.add('hidden');
    renderCustomers();
    toast('삭제했습니다.');
  }

  /* ---------------- 청구 입력 / 칩 ---------------- */
  const CHIP_LABEL = {
    질병: '질병', 상해: '상해', 교통사고: '교통사고',
    최초: '최초 청구', 신규: '최초 청구', 추가: '동일사고 추가',
    입원: '입원', 통원: '통원',
    실손의료비: '실손의료비', 입원일당: '입원일당', 진단: '진단비', 수술: '수술비',
    사망: '사망', 장해: '후유장해', 비용: '비용', 기타: '기타',
    // 보상안내 방법 (v1.12.3 — 삼성화재 1p 안내방법 칸)
    문자메시지: '문자메시지', email: 'e-mail', '팩스': '팩스', '유선': '유선(전화)', '우편': '우편'
  };
  const CHIP_GROUP = [
    { key: 'accidentType', el: '#chipsAccidentType', single: true },
    { key: 'claimKind', el: '#chipsClaimKind', single: true },
    { key: 'treatType', el: '#chipsTreatType', single: true },
    { key: 'claimCoverage', el: '#chipsCoverage', single: false }
  ];

  function renderChips() {
    const checks = mergedChecks();
    CHIP_GROUP.forEach((g) => {
      const box = $(g.el);
      if (!box) return;
      const options = Object.keys(checks[g.key] || {});
      const label = box.previousElementSibling;
      box.innerHTML = '';
      if (!options.length) {
        box.classList.add('hidden');
        if (label && label.classList.contains('field-label')) label.classList.add('hidden');
        return;
      }
      box.classList.remove('hidden');
      if (label && label.classList.contains('field-label')) label.classList.remove('hidden');
      options.forEach((val) => {
        const b = document.createElement('button');
        b.className = 'chip' + (isSelected(g.key, val) ? ' on' : '');
        b.textContent = CHIP_LABEL[val] || val;
        b.dataset.value = val;
        b.addEventListener('click', () => {
          toggleChip(g.key, val, g.single, b);
        });
        box.appendChild(b);
      });
    });
  }

  function isSelected(group, val) {
    const cur = state.claims[group];
    return Array.isArray(cur) ? cur.indexOf(val) >= 0 : cur === val;
  }
  function toggleChip(group, val, single, btn) {
    if (single) state.claims[group] = state.claims[group] === val ? null : val;
    else {
      const arr = Array.isArray(state.claims[group]) ? state.claims[group].slice() : [];
      const i = arr.indexOf(val);
      if (i >= 0) arr.splice(i, 1); else arr.push(val);
      state.claims[group] = arr;
    }
    // 목록 전체를 다시 그리지 않고 눌린 칩만 갱신(깜빡임 없음)
    const box = btn && btn.parentElement;
    if (box) {
      Array.from(box.children).forEach((c) => {
        c.classList.toggle('on', isSelected(group, c.dataset.value));
      });
    } else {
      renderChips();
    }
  }

  /* ---------------- 서명 ---------------- */
  function createPad(canvasSel, hintSel, key) {
    return {
      canvas: null, ctx: null, drawing: false, dirty: false, last: null, key: key,
      init() {
        this.canvas = $(canvasSel);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
        const c = this.canvas;
        const hint = $(hintSel);
        const pos = (e) => {
          const r = c.getBoundingClientRect();
          return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
        };
        const start = (e) => {
          if (!c.width) return;
          e.preventDefault();
          this.drawing = true;
          this.last = pos(e);
          if (hint) hint.style.display = 'none';
          this.ctx.lineWidth = 2.6 * (c.width / c.clientWidth);
          this.ctx.lineCap = 'round';
          this.ctx.lineJoin = 'round';
          this.ctx.strokeStyle = '#12233a';
          this.ctx.beginPath();
          this.ctx.moveTo(this.last.x, this.last.y);
          this.ctx.lineTo(this.last.x + (e.pointerType === 'mouse' ? 0.1 : 1.6), this.last.y + 0.1);
          this.ctx.stroke();
          this.dirty = true;
        };
        const move = (e) => {
          if (!this.drawing) return;
          e.preventDefault();
          const p = pos(e);
          this.ctx.lineWidth = 2.6 * (c.width / c.clientWidth);
          this.ctx.lineCap = 'round';
          this.ctx.lineJoin = 'round';
          this.ctx.strokeStyle = '#12233a';
          this.ctx.beginPath();
          this.ctx.moveTo(this.last.x, this.last.y);
          this.ctx.quadraticCurveTo(this.last.x, this.last.y, (this.last.x + p.x) / 2, (this.last.y + p.y) / 2);
          this.ctx.lineTo(p.x, p.y);
          this.ctx.stroke();
          this.last = p;
        };
        const end = () => { this.drawing = false; this.last = null; if (this.dirty) this.commit(); };
        c.addEventListener('pointerdown', start);
        c.addEventListener('pointermove', move);
        c.addEventListener('pointerup', end);
        c.addEventListener('pointerleave', end);
        c.addEventListener('pointercancel', end);
      },
      resize() {
        const c = this.canvas;
        if (!c) return;
        const rect = c.getBoundingClientRect();
        if (!rect.width) return;               // 숨겨진 상태(수익자 별도 서명)에서는 건너뜀
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const data = c.width ? c.toDataURL() : null;
        c.width = Math.floor(rect.width * dpr);
        c.height = Math.floor(rect.height * dpr);
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        if (data && this.dirty) {
          const img = new Image();
          img.onload = () => ctx.drawImage(img, 0, 0, c.width, c.height);
          img.src = data;
        }
      },
      clear() {
        const c = this.canvas;
        if (!c) return;
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.fillStyle = '#fff';
        this.ctx.fillRect(0, 0, c.width, c.height);
        this.dirty = false;
        state[this.key] = null;
        const hint = $(hintSel);
        if (hint) hint.style.display = '';
      },
      /* 잉크 영역만 잘라 투명 PNG 로 */
      commit() {
        const c = this.canvas;
        const ctx = this.ctx;
        const w = c.width, h = c.height;
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        let minX = w, minY = h, maxX = 0, maxY = 0, found = false;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            // 흰 배경 대비 어두운 픽셀
            if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) {
              found = true;
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (!found) return;
        const padPx = 8;
        minX = Math.max(0, minX - padPx); minY = Math.max(0, minY - padPx);
        maxX = Math.min(w, maxX + padPx); maxY = Math.min(h, maxY + padPx);
        const cw = maxX - minX, chh = maxY - minY;
        const out = document.createElement('canvas');
        out.width = cw; out.height = chh;
        const octx = out.getContext('2d');
        octx.drawImage(c, minX, minY, cw, chh, 0, 0, cw, chh);
        const id = octx.getImageData(0, 0, cw, chh);
        const od = id.data;
        for (let i = 0; i < od.length; i += 4) {
          const v = (od[i] + od[i + 1] + od[i + 2]) / 3;
          if (v > 235) { od[i + 3] = 0; }
          else {
            // 진하게
            const k = Math.max(0, (v - 40) / 215);
            od[i] = 18 * (1 - k) + od[i] * k * 0.2;
            od[i + 1] = 26 * (1 - k) + od[i + 1] * k * 0.2;
            od[i + 2] = 44 * (1 - k) + od[i + 2] * k * 0.2;
            od[i + 3] = 255;
          }
        }
        octx.putImageData(id, 0, 0);
        state[this.key] = out.toDataURL('image/png');
      },
      typeName() {
        const cust = currentCustomer();
        const typed = this.key === 'signature2'
          ? (contractorData().name || (cust ? cust.name : ''))
          : (cust ? cust.name : '');
        if (!typed) { toast('고객을 먼저 선택하세요.'); return; }
        const cv = this.canvas, ctx = this.ctx;
        if (!cv.width) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = '#12233a';
        ctx.font = 'italic 600 ' + Math.floor(cv.height * 0.42) + 'px "Nanum Brush Script","Segoe Script",cursive';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(typed, cv.width / 2, cv.height / 2);
        const hint = $(hintSel);
        if (hint) hint.style.display = 'none';
        this.dirty = true;
        this.commit();
        toast('이름으로 서명을 채웠습니다.');
      }
    };
  }
  const pad = createPad('#signPad', '#signHint', 'signature');
  const pad2 = createPad('#signPad2', '#signHint2', 'signature2');

  /* 서명 패드 없이(다른 단계에서 발행) 계약자 서명이 비었을 때 쓰는 이름 서명 이미지 */
  function typedSignatureDataUrl(name) {
    const text = String(name || '').trim();
    if (!text) return null;
    const cv = document.createElement('canvas');
    cv.width = 480; cv.height = 180;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#12233a';
    ctx.font = 'italic 600 86px "Nanum Brush Script","Segoe Script",cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cv.width / 2, cv.height / 2);
    // 여백을 잘라 투명 PNG 로 (서명 패드 commit() 과 같은 규칙)
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const d = img.data;
    let minX = cv.width, minY = cv.height, maxX = 0, maxY = 0, found = false;
    for (let y = 0; y < cv.height; y++) {
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) {
          found = true;
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (!found) return null;
    const padPx = 10;
    minX = Math.max(0, minX - padPx); minY = Math.max(0, minY - padPx);
    maxX = Math.min(cv.width, maxX + padPx); maxY = Math.min(cv.height, maxY + padPx);
    const cw = maxX - minX, ch = maxY - minY;
    const out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(cv, minX, minY, cw, ch, 0, 0, cw, ch);
    return out.toDataURL('image/png');
  }

  /* ---------------- 필요 서류 체크리스트 (v1.11.0) --------------
     기준: 각 보험사 공개 '보험금 청구 필요서류' 안내(2026-12 확인)와 손해보험협회
     실손 청구서류 표준안. 청구 유형(입원/통원/수술/진단…) + 진료비 금액대 +
     선택한 보험사별 기준을 합쳐 가장 엄격한 쪽을 '필수'로 보여준다.
     차단하지 않고 체크·경고만 한다(실무 진행을 막지 않음). */
  const DOC_STATE_ICON = { none: '⬜', ready: '✅', na: '➖' };
  const DOC_STATE_LABEL = { none: '미첨부', ready: '준비됨', na: '해당없음' };
  const DOC_LEVEL_RANK = { req: 2, chk: 1, opt: 0 };
  const DOC_LEVEL_LABEL = { req: '필수', chk: '확인', opt: '선택' };

  /* 보험사별 청구서류 기준 — tier
     std     : 협회 표준안(통원 3만원 초과 처방전, 입원 50만원 초과 진단서)
     samsung : 통원 처방전 3만원 이상 / 세부내역서 비급여 5만원 이상(2017.4 이후 가입은 전 건)
     hyundai : 통원은 금액과 무관하게 처방전·세부내역서 */
  const DOC_INSURER = {
    db: { name: 'DB손보', tier: 'std' },
    kb: { name: 'KB손보', tier: 'std' },
    samsung: { name: '삼성화재', tier: 'samsung' },
    hyundai: { name: '현대해상', tier: 'hyundai' },
    meritz: { name: '메리츠화재', tier: 'std', note: '다친 경우 사고사실확인서를 요청할 수 있어요' },
    hanwha: { name: '한화손보', tier: 'std' },
    heungkuk: { name: '흥국화재', tier: 'std' },
    nh: { name: 'NH농협손보', tier: 'std' },
    hana: { name: '하나손보', tier: 'std' },
    lina: { name: '라이나손보', tier: 'std' },
    yebyeol: { name: '예별손보', tier: 'std' }
  };

  /* 첨부 파일명에서 서류를 알아본다 */
  const DOC_KEYWORDS = {
    receipt: /(영수증|계산서|수납|receipt)/i,
    detail: /(세부\s*내역|세부내역서|상세내역|명세서|detail)/i,
    prescription: /(처방전|처방|약제|prescription)/i,
    pharmacy: /(약국|약제비|pharmacy)/i,
    admission: /(입퇴원|입원확인|퇴원확인|진료확인서|재원확인|admission)/i,
    surgery: /(수술확인|수술기록|수술|surgery)/i,
    diagnosis: /(진단서|진단명|diagnosis)/i,
    xray: /(x-?ray|엑스레이|mri|\bct\b|초진|영상|방사선)/i,
    opinion: /(소견서|소견|의무기록|진료기록|진료차트)/i,
    death: /(사망진단|사망신고|death)/i,
    disability: /(후유장해|장해|disability)/i,
    accident: /(사실확인|사고확인|경찰|소방|교통사고)/i,
    family: /(가족관계|상세가족)/i
  };

  function docAmount() {
    const el = $('#docAmount');
    const n = Number(digitsOnly(el ? el.value : state.docCheck.amount) || 0);
    return n > 0 ? n : 0;
  }
  function docNonBenefit() {
    const el = $('#docNonBenefit');
    return el ? !!el.checked : !!state.docCheck.nonBenefit;
  }
  function wonText(n) {
    return String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* 피보험자 만 나이 — 주민번호 앞자리·성별자리로 계산한다(모르면 null) */
  function insuredAgeNow() {
    const c = currentCustomer();
    if (!c) return null;
    const d = rrnDigitsOf(c);
    if (d.length !== 13) return null;
    const g = d.charAt(6);
    let year = 0;
    if ('3478'.indexOf(g) >= 0) year = 2000 + Number(d.slice(0, 2));
    else if ('1256'.indexOf(g) >= 0) year = 1900 + Number(d.slice(0, 2));
    else if (g === '9' || g === '0') year = 1800 + Number(d.slice(0, 2));
    if (!year) return null;
    const now = new Date();
    let age = now.getFullYear() - year;
    const mm = Number(d.slice(2, 4)), dd = Number(d.slice(4, 6));
    if (now.getMonth() + 1 < mm || (now.getMonth() + 1 === mm && now.getDate() < dd)) age -= 1;
    return age;
  }

  /* 피보험자가 만 19세 미만인지 — 주민번호 앞자리·성별자리로 계산(잠금 상태면 알 수 없음) */
  function insuredIsMinor() {
    const age = insuredAgeNow();
    return age != null && age < 19;
  }

  /* 만 14세 미만 — 개인정보 처리 동의는 법정대리인이 서명한다(5p 동의자 법정대리인 칸) */
  function insuredIsUnder14() {
    const age = insuredAgeNow();
    return age != null && age < 14;
  }

  /* 청구 유형 읽기 — 양식마다 코드가 달라(입원/통원 vs 입원일당/실손의료비) 뜻으로 맞춘다 */
  function docClaimContext() {
    const claims = state.claims || {};
    const cov = Array.isArray(claims.claimCoverage)
      ? claims.claimCoverage.slice()
      : (claims.claimCoverage ? [claims.claimCoverage] : []);
    const has = (...vals) => vals.some((v) => cov.indexOf(v) >= 0);
    const treat = claims.treatType || '';
    const inpatient = treat === '입원' || has('입원');
    const outpatient = treat === '통원' || has('통원') || !inpatient;
    const detailText = [
      ($('#fDiagnosis') || {}).value || '',
      ($('#fDetail') || {}).value || ''
    ].join(' ');
    return {
      cov: cov, treat: treat, inpatient: inpatient, outpatient: outpatient,
      surgery: has('수술', '수술비'),
      diagBenefit: has('진단', '진단비'),
      death: has('사망'),
      disability: has('장해'),
      accidentType: claims.accidentType || '',
      text: detailText
    };
  }

  function docCheckModel() {
    const ctx = docClaimContext();
    const amount = docAmount();
    const nonBenefit = docNonBenefit();
    const profs = selectedTemplates().map((t) => DOC_INSURER[t.id] || { name: t.shortName || t.insurer || t.id, tier: 'std' });
    const items = [];
    const add = (key, label, level, note, who) => {
      let cur = items.find((i) => i.key === key);
      if (!cur) {
        cur = { key: key, label: label, level: level, notes: [], who: [] };
        items.push(cur);
      }
      if (DOC_LEVEL_RANK[level] > DOC_LEVEL_RANK[cur.level]) cur.level = level;
      if (note && cur.notes.indexOf(note) < 0) cur.notes.push(note);
      if (who && cur.who.indexOf(who) < 0) cur.who.push(who);
    };
    const nonBenefitHint = nonBenefit || /도수|체외충격파|비급여|주사|한방|물리치료/.test(ctx.text);

    /* 1) 공통 기본 */
    add('receipt', '진료비 계산서·영수증', 'req', '표준영수증만 인정 · 카드전표·납입확인서 불가');

    /* 2) 진료비 세부내역서 — 입원은 기본, 통원은 금액대·보험사별로 다르다 */
    if (ctx.inpatient) add('detail', '진료비 세부내역서', 'req', '입원은 기본 첨부');
    if (ctx.outpatient) {
      profs.forEach((p) => {
        if (p.tier === 'hyundai') {
          add('detail', '진료비 세부내역서', 'req', '통원도 세부내역서 기본', p.name);
        } else if (p.tier === 'samsung') {
          if (amount >= 50000) add('detail', '진료비 세부내역서', 'req', '비급여 5만원 이상이면 필수', p.name);
          else add('detail', '진료비 세부내역서', 'chk', '비급여 5만원 미만은 생략 가능(2017.4 이후 가입은 전 건 필요)', p.name);
        } else if (amount > 30000) {
          add('detail', '진료비 세부내역서', 'req', '3만원 초과 통원은 기본 첨부', p.name);
        } else {
          add('detail', '진료비 세부내역서', 'chk', '비급여 항목이 없으면 생략 가능', p.name);
        }
      });
    }
    if (nonBenefitHint) add('detail', '진료비 세부내역서', 'req', '비급여 항목이 있어 필수');

    /* 3) 처방전 — 통원 3만원 초과면 질병분류기호 필요(삼성은 3만원 이상, 현대는 금액 무관) */
    if (ctx.outpatient) {
      profs.forEach((p) => {
        if (p.tier === 'hyundai') {
          add('prescription', '처방전 (질병분류기호)', 'req', '금액과 무관하게 필요', p.name);
        } else if (p.tier === 'samsung') {
          if (!amount) add('prescription', '처방전 (질병분류기호)', 'chk', '3만원 이상이면 필수', p.name);
          else if (amount >= 30000) add('prescription', '처방전 (질병분류기호)', 'req', '3만원 이상이면 필수', p.name);
          else add('prescription', '처방전 (질병분류기호)', 'opt', '3만원 미만은 생략 가능', p.name);
        } else if (!amount) {
          add('prescription', '처방전 (질병분류기호)', 'chk', '3만원 초과 통원이면 필수', p.name);
        } else if (amount > 30000) {
          add('prescription', '처방전 (질병분류기호)', 'req', '3만원 초과 통원은 질병분류기호 필요', p.name);
        } else {
          add('prescription', '처방전 (질병분류기호)', 'opt', '3만원 이하는 생략 가능(약국 영수증은 필요)', p.name);
        }
      });
      add('pharmacy', '약국 영수증 (약제비)', 'chk', '약을 처방받았으면 병원 영수증과 따로 필요');
    } else if (ctx.inpatient) {
      add('prescription', '처방전 (퇴원약)', 'opt', '퇴원 처방약을 함께 청구할 때만');
    }

    /* 4) 입원 */
    if (ctx.inpatient) {
      add('admission', '입퇴원확인서', 'req', '진단명·질병분류코드·입퇴원기간 기재');
      if (!amount || amount > 500000) {
        add('diagnosis', '진단서', 'req', amount ? '입원 50만원 초과는 진단서 필수' : '입원 50만원 초과면 진단서 필수');
      } else {
        add('diagnosis', '진단서', 'opt', '50만원 이하 입원은 입퇴원확인서로 대체 가능');
      }
    }

    /* 5) 담보별 */
    if (ctx.surgery) add('surgery', '수술확인서', 'req', '수술명·수술일·질병분류코드 기재 · 필요 시 수술기록지');
    if (ctx.diagBenefit) add('diagnosis', '진단서', 'req', '진단비 청구는 진단명·질병분류코드가 찍힌 진단서');
    if (ctx.death) add('death', '사망진단서', 'req', '사망일시·원인·질병분류코드 기재');
    if (ctx.disability) add('disability', '후유장해진단서', 'req', '장해율·향후 치료 의견 기재');

    /* 6) 상해·골절 */
    if (ctx.accidentType === '교통사고') {
      add('accident', '교통사고 사실확인원', 'chk', '경찰·보험사 사고확인서를 진단서와 함께');
    } else if (ctx.accidentType === '상해') {
      add('accident', '사고 입증서류', 'opt', '사고사실확인서·목격자 진술 등을 요청받을 수 있어요');
    }
    if (ctx.accidentType === '상해' || ctx.accidentType === '교통사고') {
      profs.forEach((p) => { if (p.note) add('accident', '사고 입증서류', 'opt', p.note, p.name); });
    }
    if (/골절|인대|파열|염좌|탈골/.test(ctx.text) || ctx.accidentType === '상해' || ctx.accidentType === '교통사고') {
      add('xray', '영상자료(X-ray·MRI)·초진차트', 'chk', '골절·수술·검사 청구는 영상·초진차트 요청이 잦아요');
    }

    /* 7) 비급여 특이진료 — 보완 요청이 가장 잦은 구간 */
    if (nonBenefitHint) {
      add('opinion', '의사 소견서·의무기록', 'chk', '도수·체외충격파·비급여 주사는 소견서·진료기록 요청이 잦아요');
    }

    /* 8) 미성년자 */
    if (insuredIsMinor()) {
      add('family', '가족관계증명서 (상세)', 'chk', '미성년자 청구는 법정대리인 확인용으로 함께 요청돼요');
    }

    const order = ['receipt', 'detail', 'prescription', 'pharmacy', 'admission', 'diagnosis', 'surgery', 'xray', 'opinion', 'death', 'disability', 'accident', 'family'];
    items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    return { items: items, amount: amount, ctx: ctx, profs: profs };
  }

  /* 첨부 파일명으로 자동 인식한 서류 */
  function docMatched() {
    const out = {};
    (state.attachments || []).forEach((a) => {
      const name = String(a.name || '');
      if (!name) return;
      Object.keys(DOC_KEYWORDS).forEach((k) => {
        if (!DOC_KEYWORDS[k].test(name)) return;
        // '진료비세부내역서'는 영수증이 아니다
        if (k === 'receipt' && /세부|상세\s*내역/.test(name) && !/영수증|계산서/.test(name)) return;
        out[k] = out[k] || [];
        if (out[k].indexOf(name) < 0) out[k].push(name);
      });
    });
    return out;
  }

  /* 지금 항목의 상태 — 사용자가 직접 고른 값 > 첨부에서 인식 > 미첨부 */
  function docStateOf(key, matched) {
    const m = matched || docMatched();
    if (state.docCheck.manual && state.docCheck.manual[key]) return state.docCheck.manual[key];
    if (m[key] && m[key].length) return 'ready';
    return 'none';
  }

  function docCheckStatus() {
    const model = docCheckModel();
    const matched = docMatched();
    const rows = model.items.map((it) => {
      const st = docStateOf(it.key, matched);
      return {
        key: it.key, label: it.label, level: it.level, notes: it.notes, who: it.who,
        state: st, auto: st === 'ready' && !(state.docCheck.manual || {})[it.key], file: (matched[it.key] || [])[0] || ''
      };
    });
    const req = rows.filter((r) => r.level === 'req');
    const missing = req.filter((r) => r.state === 'none');
    const done = req.filter((r) => r.state === 'ready');
    return { rows: rows, req: req, missing: missing, done: done, model: model };
  }

  function renderDocCheck() {
    const box = $('#docCheckList');
    if (!box) return;
    const st = docCheckStatus();
    const rows = st.rows;
    const ctx = st.model.ctx;
    const sub = $('#docCheckSub');
    if (sub) {
      const kinds = [];
      if (ctx.inpatient) kinds.push('입원');
      if (ctx.outpatient) kinds.push('통원');
      if (ctx.surgery) kinds.push('수술비');
      if (ctx.diagBenefit) kinds.push('진단비');
      if (ctx.death) kinds.push('사망');
      if (ctx.disability) kinds.push('후유장해');
      const names = st.model.profs.map((p) => p.name);
      sub.textContent = (kinds.length ? kinds.join(' · ') : '청구 유형 미선택') +
        (names.length ? ' · ' + names.join(' · ') + ' 기준' : ' · 보험사 미선택');
    }
    const badge = $('#docCheckBadge');
    if (badge) {
      badge.classList.remove('warn', 'done');
      if (!st.req.length) {
        badge.textContent = '서류 없음';
      } else if (st.missing.length) {
        badge.textContent = '필수 ' + st.req.length + '건 중 ' + st.missing.length + '건 미첨부';
        badge.classList.add('warn');
      } else if (st.done.length < st.req.length) {
        badge.textContent = '필수 ' + st.req.length + '건 점검 완료';
      } else {
        badge.textContent = '필수 ' + st.req.length + '건 준비';
        badge.classList.add('done');
      }
    }
    box.innerHTML = '';
    if (!rows.length) {
      box.innerHTML = '<p class="mini-note">3단계에서 청구 유형을 고르면 필요한 서류가 여기에 맞춰집니다.</p>';
    }
    rows.forEach((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'doc-row st-' + r.state;
      btn.dataset.doc = r.key;
      btn.dataset.state = r.state;
      btn.setAttribute('aria-label', r.label + ' ' + DOC_STATE_LABEL[r.state]);
      const note = [r.notes[0] || '', r.who.length ? r.who.join('·') + ' 기준' : ''].filter(Boolean).join(' · ');
      btn.innerHTML =
        '<span class="doc-state">' + DOC_STATE_ICON[r.state] + ' ' + DOC_STATE_LABEL[r.state] + '</span>' +
        '<span class="doc-body">' +
          '<span class="doc-name">' + esc(r.label) +
            (r.auto ? '<span class="doc-auto">첨부 인식</span>' : '') + '</span>' +
          (note ? '<span class="doc-note">' + esc(note) + '</span>' : '') +
        '</span>' +
        '<span class="doc-level lv-' + r.level + '">' + DOC_LEVEL_LABEL[r.level] + '</span>';
      box.appendChild(btn);
    });

    const warn = $('#docCheckWarn');
    if (warn) {
      const show = st.missing.length > 0;
      warn.classList.toggle('hidden', !show);
      if (show) {
        warn.innerHTML = '⚠️ 빠진 서류가 있으면 보험사에서 보완 요청이 나올 수 있어요' +
          '<br><span>' + esc(st.missing.map((r) => r.label).join(', ')) + '</span>';
      }
    }
    const note = $('#docCheckNote');
    if (note) {
      const n = st.rows.length;
      note.textContent = n
        ? '항목을 누르면 ⬜ 미첨부 → ✅ 준비됨 → ➖ 해당없음 순서로 바뀝니다. 첨부한 파일 이름에 서류명이 들어 있으면 자동으로 체크됩니다.'
        : '3단계에서 청구 유형을 고르면 필요한 서류가 여기에 맞춰집니다.';
    }
  }

  function cycleDocState(key) {
    const cur = docStateOf(key);
    const next = cur === 'none' ? 'ready' : (cur === 'ready' ? 'na' : 'none');
    state.docCheck.manual = state.docCheck.manual || {};
    state.docCheck.manual[key] = next;
    renderDocCheck();
  }

  function resetDocCheck() {
    state.docCheck = { manual: {}, nonBenefit: false, amount: '' };
    const amt = $('#docAmount');
    if (amt) amt.value = '';
    const nb = $('#docNonBenefit');
    if (nb) nb.checked = false;
  }

  /* ---------------- 첨부 ---------------- */
  function addFiles(files) {
    const added = [];
    Array.from(files).forEach((f) => {
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const isImg = /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name);
      if (!isPdf && !isImg) { toast('이미지와 PDF만 첨부할 수 있습니다: ' + f.name); return; }
      const a = {
        id: 'a' + Math.random().toString(36).slice(2, 9),
        file: f, name: f.name, size: f.size, kind: isPdf ? 'pdf' : 'image'
      };
      if (!isPdf) {
        // 가장자리 조정은 언제든 원본에서 다시 할 수 있게 원본을 보관한다
        a.origFile = f;
        a.origName = f.name;
      }
      state.attachments.push(a);
      if (!isPdf) added.push(a);
    });
    // 새로 붙인 파일 이름에 서류명이 있으면, 앞서 직접 골라 두었던 상태보다 첨부를 우선한다
    state.docCheck.manual = state.docCheck.manual || {};
    Array.from(files).forEach((f) => {
      const name = String(f.name || '');
      Object.keys(DOC_KEYWORDS).forEach((k) => {
        if (!name || !DOC_KEYWORDS[k].test(name)) return;
        if (k === 'receipt' && /세부|상세\s*내역/.test(name) && !/영수증|계산서/.test(name)) return;
        delete state.docCheck.manual[k];
      });
    });
    renderAttachments();
    // 사진은 한 장씩 순서대로 가장자리 조정 화면을 띄운다(PDF는 바로 첨부)
    if (added.length) openCropEditor(added, 0);
  }

  /* ---------------- 드래그 앤 드롭 (v1.14.0) ----------------
     5단계 첨부 영역에 마우스로 이미지·PDF 를 끌어다 놓으면 파일 선택과 똑같이 첨부한다.
     끌고 있는 동안에는 영역을 강조하고, 브라우저가 파일을 새 탭으로 열지 않게 막는다. */
  function initDropZone() {
    const zone = $('#dropZone');
    if (!zone) return;
    let depth = 0;
    const isFileDrag = (e) => {
      const dt = e.dataTransfer;
      if (!dt) return false;
      const types = dt.types ? Array.from(dt.types) : [];
      return types.indexOf('Files') >= 0 || (dt.files && dt.files.length > 0);
    };
    ['dragenter', 'dragover'].forEach((t) => zone.addEventListener(t, (e) => {
      if (!isFileDrag(e)) return;   // 글자·링크 끌기는 그대로 둔다
      e.preventDefault();
      e.stopPropagation();
      try { e.dataTransfer.dropEffect = 'copy'; } catch (x) { /* 무시 */ }
      if (t === 'dragenter') depth++;
      zone.classList.add('is-drag');
    }));
    zone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      depth = Math.max(0, depth - 1);
      if (!depth) zone.classList.remove('is-drag');
    });
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      depth = 0;
      zone.classList.remove('is-drag');
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) { toast('이미지나 PDF 파일을 끌어다 놓아 주세요.', 2400); return; }
      addFiles(files);
    });
    window.addEventListener('dragend', () => { depth = 0; zone.classList.remove('is-drag'); });
    // 5단계 밖에 잘못 놧을 때 브라우저가 파일을 새 탭으로 여는 것을 막는다
    ['dragover', 'drop'].forEach((t) => document.addEventListener(t, (e) => {
      if (e.target && e.target.closest) {
        if (e.target.closest('#dropZone') || e.target.closest('#cropModal')) return;
      }
      if (!isFileDrag(e)) return;
      e.preventDefault();
      if (t === 'drop') toast('파일은 5단계의 📎 영역에 끌어다 놓아 주세요.', 2600);
    }));
  }

  function openCropEditor(list, startIndex) {
    if (!window.ClaimCrop || !list || !list.length) return;
    window.ClaimCrop.edit(list, startIndex || 0, {
      onUpdate: () => renderAttachments(),
      onFinish: () => renderAttachments()
    });
  }
  function renderAttachments() {
    const box = $('#attachList');
    box.innerHTML = '';
    state.attachments.forEach((a, i) => {
      const row = document.createElement('div');
      row.className = 'attach-item';
      const thumbId = 'th_' + a.id;
      row.innerHTML =
        '<div class="attach-thumb" id="' + thumbId + '">' + (a.kind === 'pdf' ? '📄' : '🖼') + '</div>' +
        '<div class="attach-body">' +
          '<div class="attach-name">' + (i + 1) + '. ' + esc(a.name) + '</div>' +
          '<div class="attach-size">' + a.kind.toUpperCase() +
            (a.edited ? ' <span class="edited-tag">보정</span>' : '') +
            ' · ' + fmtSize(a.size) + '</div>' +
        '</div>' +
        '<div class="attach-actions">' +
          (a.kind === 'image' ? '<button class="mini-btn mini-text" data-act="crop" title="자르기 · 원근 보정">✂️ 보정</button>' : '') +
          '<button class="mini-btn" data-act="up" title="위로">↑</button>' +
          '<button class="mini-btn" data-act="down" title="아래로">↓</button>' +
          '<button class="mini-btn" data-act="del" title="삭제">✕</button>' +
        '</div>';
      row.addEventListener('click', (ev) => {
        const act = ev.target.closest('[data-act]');
        if (!act) return;
        const k = act.dataset.act;
        const idx = state.attachments.indexOf(a);
        if (k === 'crop') {
          openCropEditor([a], 0);
          return;
        }
        if (k === 'up' && idx > 0) {
          state.attachments.splice(idx - 1, 0, state.attachments.splice(idx, 1)[0]);
        } else if (k === 'down' && idx < state.attachments.length - 1) {
          state.attachments.splice(idx + 1, 0, state.attachments.splice(idx, 1)[0]);
        } else if (k === 'del') {
          state.attachments.splice(idx, 1);
          if (a.thumbUrl) { URL.revokeObjectURL(a.thumbUrl); a.thumbUrl = ''; }
        }
        renderAttachments();
      });
      box.appendChild(row);
      if (a.kind === 'image') {
        if (!a.thumbUrl) a.thumbUrl = URL.createObjectURL(a.file);
        const img = document.createElement('img');
        img.className = 'attach-thumb';
        img.src = a.thumbUrl;
        const holder = row.querySelector('#' + thumbId);
        if (holder) holder.replaceWith(img);
      }
    });
    renderDocCheck();
  }

  /* ---------------- PDF 생성 ---------------- */
  function readFileBytes(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(new Uint8Array(r.result));
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(file);
    });
  }

  async function getFontBytes() {
    if (state.fontBytes) return state.fontBytes;
    const res = await fetch('assets/NanumGothic.ttf');
    if (!res.ok) throw new Error('한글 폰트를 불러오지 못했습니다.');
    state.fontBytes = new Uint8Array(await res.arrayBuffer());
    return state.fontBytes;
  }

  function fitSize(font, text, size, maxWidth) {
    if (!maxWidth) return size;
    let s = size;
    while (s > 4 && font.widthOfTextAtSize(text, s) > maxWidth) s -= 0.2;
    return s;
  }

  function wrapText(font, text, size, maxWidth) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const next = cur ? cur + ' ' + w : w;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) cur = next;
      else {
        if (cur) lines.push(cur);
        if (font.widthOfTextAtSize(w, size) > maxWidth) {
          // 단어 하나가 폭을 넘으면 글자 단위로 자른다
          let chunk = '';
          Array.from(w).forEach((ch) => {
            if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) { lines.push(chunk); chunk = ch; }
            else chunk += ch;
          });
          cur = chunk;
        } else cur = w;
      }
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function splitDateTime(iso, time) {
    const d = normalizeDateKR(iso) || todayISO();
    const t = time || '';
    return { y: d.slice(0, 4), m: d.slice(5, 7), d: d.slice(8, 10), h: t ? t.slice(0, 2) : '', mi: t ? t.slice(3, 5) : '' };
  }

  function isSignKey(key) {
    return key.indexOf('signature') >= 0 || /Sign[A-Z]?\d*$/.test(key);
  }

  async function drawSignatureImage(doc, field, dataUrl) {
    if (!dataUrl || !field) return;
    const page = doc.getPage(field.page == null ? 0 : field.page);
    const png = await doc.embedPng(dataUrl);
    const boxW = field.w, boxH = field.h;
    const scale = Math.min(boxW / png.width, boxH / png.height);
    const w = png.width * scale, h = png.height * scale;
    page.drawImage(png, {
      x: field.x + (boxW - w) / 2,
      y: page.getHeight() - field.y - field.h + (boxH - h) / 2,
      width: w, height: h
    });
  }

  async function buildPdf(tplArg) {
    const tpl = tplArg || state.template;
    const cust = currentCustomer();
    if (!tpl) throw new Error('보험사를 선택하세요.');
    if (!cust) throw new Error('고객을 선택하세요.');
    if (!isUnlocked()) throw new Error('잠금을 해제하세요.');

    const rrn = digitsOnly(rrnOf(cust));
    if (rrn.length !== 13) throw new Error('주민번호 13자리를 확인할 수 없습니다. 고객 정보를 확인하세요.');

    const { PDFDocument, rgb, degrees } = PDFLib;

    const tplBytes = await templateBytes(tpl.file);
    const doc = await PDFDocument.load(tplBytes);
    doc.registerFontkit(window.fontkit);
    const fontBytes = await getFontBytes();
    // subset:true 는 NanumGothic 서브셋의 글리프 매핑이 깨져 한글이 뭉개지므로 전체 임베드(약 730KB)를 사용한다
    const font = await doc.embedFont(fontBytes, { subset: false });
    const ink = rgb(0.03, 0.06, 0.28);
    const mark = rgb(0.75, 0.12, 0.05);
    const pageAt = (f) => doc.getPage(f && f.page != null ? f.page : tpl.pageIndex);
    const firstPage = doc.getPage(tpl.pageIndex);
    const opt = state.opts;

    const dateParts = splitDateTime($('#fAccidentDate').value, $('#fAccidentTime').value);
    const writeDate = ($('#fWriteDate').value || todayISO()).split('-');
    const incident = {
      accidentDate: dateParts,
      writeDate: writeDate,
      detail: $('#fDetail').value.trim(),
      diagnosis: $('#fDiagnosis').value.trim()
    };

    const otherRecipient = (opt.recipient || []).indexOf('other') >= 0;
    const autoAccount = opt.accountMode === 'auto';

    /* ---- 계약자 / 피보험자 / 수익자 ----
       동일이면 모두 피보험자, 분리면 계약자 칸은 계약자, 수익자 칸은 계약자(=법정대리인). */
    const sameParty = opt.contractorSame !== false;
    const cData = contractorData();
    const cName = sameParty ? cust.name : (cData.name || cust.name);
    const cRrnDigits = sameParty ? rrn : cData.rrn;
    const cRrnText = cRrnDigits.length === 13
      ? cRrnDigits.slice(0, 6) + '-' + cRrnDigits.slice(6) : cRrnDigits;
    const cRelation = sameParty ? '' : cData.relation;
    const insuredSig = state.signature;
    const contractorSig = sameParty ? state.signature
      : (state.signature2 || (cData.name ? typedSignatureDataUrl(cData.name) : null));
    const beneficiaryName = cName;
    const beneficiarySig = sameParty ? insuredSig : contractorSig;
    const signerName = (sameParty || tpl.signerOnSeparate === 'insured') ? cust.name : cName;
    const signerSig = (sameParty || tpl.signerOnSeparate === 'insured') ? insuredSig : contractorSig;
    const rrnText = rrn.slice(0, 6) + '-' + rrn.slice(6);
    // 보상안내 받으실 분이 계약자면 계약자 이름·휴대전화를 쓴다
    const recIsContractor = !sameParty && (opt.recipient || []).indexOf('contractor') >= 0;
    const recPhoneAuto = (recIsContractor && cData.phone) ? cData.phone : (cust.phone || '');
    const recNameAuto = otherRecipient ? '' : (recIsContractor ? cName : cust.name);
    // 3단계에 직접 입력한 값이 먼저다 (v1.12.3 — 비우면 고른 분 값으로 대신한다)
    const recName = ($('#fRecipientName') ? $('#fRecipientName').value.trim() : '') || recNameAuto;
    const recPhone = ($('#fRecipientPhone') ? $('#fRecipientPhone').value.trim() : '') || recPhoneAuto;
    // 기타만 골랐는데 입력칸도 비었으면 피보험자 연락처를 '기타' 칸에 찍지 않는다
    const recKeepForOther = otherRecipient && !(opt.recipient || []).some((r) => r === 'contractor' || r === 'insured');
    const recPhoneForLabel = (recKeepForOther && !(($('#fRecipientPhone') || {}).value || '').trim()) ? '' : recPhone;
    const signerPhone = sameParty ? (cust.phone || '') : (cData.phone || cust.phone || '');

    /* ---- 보험금 수령 계좌의 예금주 ----
       예금주가 누구인지에 따라 예금주 주민번호·피보험자와의 관계 칸이 정해진다(v1.8.1).
       본인 청구 = 피보험자 본인 / 분리 청구에서 계약자 계좌면 계약자 / 그 밖의 제3자 계좌는 비워 둔다. */
    const holderName = autoAccount ? '' : ($('#fHolder').value.trim() || (sameParty ? cust.name : cName));
    const holderIsInsured = !!holderName && holderName === cust.name;
    const holderIsContractor = !sameParty && !!holderName && holderName === cName;
    const holderRrnDigits = holderIsContractor ? cRrnDigits : (holderIsInsured ? rrn : '');
    const holderRelation = holderIsInsured ? '본인' : (holderIsContractor ? (cRelation || '') : '');

    const values = {
      name: cust.name,
      rrn: rrnText,
      insuredName: cust.name,
      insuredRrn: rrnText,
      insuredPhone: formatPhoneKR(cust.phone),
      phone: formatPhoneKR(cust.phone),
      email: cust.email || '',
      company: $('#fCompany').value.trim(),
      dept: $('#fDept').value.trim(),
      job: $('#fJob').value.trim(),
      address: $('#fAddress').value.trim(),
      contractorName: cName,
      contractorRrn: cRrnText,
      contractorRelation: cRelation,
      contactName: recName,
      contactPhone: formatPhoneKR(recPhoneForLabel),
      signerPhone: formatPhoneKR(signerPhone),
      recipientPhone: formatPhoneKR(recPhoneForLabel),
      recipientName: recName,
      recipientRelation: otherRecipient ? ($('#fRecipientRelation').value || '').trim() : '',
      diagnosis: incident.diagnosis,
      hospital: $('#fHospital').value.trim(),
      accidentPlace: $('#fPlace').value.trim(),
      bank: autoAccount ? '' : $('#fBank').value.trim(),
      account: autoAccount ? '' : $('#fAccount').value.trim(),
      holder: holderName,
      holderRrn: holderRrnDigits.length === 13
        ? holderRrnDigits.slice(0, 6) + '-' + holderRrnDigits.slice(6) : '',
      holderRelation: holderRelation,
      accidentDateText: dateParts.y + '. ' + Number(dateParts.m) + '. ' + Number(dateParts.d) + '.',
      signName: signerName,
      signName1: signerName,
      signName5: signerName,
      signNameC: signerName,
      contractorSignName: cName,
      contractorSignName5: cName,
      beneficiaryName: beneficiaryName,
      beneficiaryName5: beneficiaryName,
      beneficiaryRelation: cRelation
    };
    /* 같은 칸 이름이 양식마다 달라도 사람별로 풀린다 */
    function personOfKey(key) {
      if (key.indexOf('contractor') === 0) return 'contractor';
      if (key.indexOf('beneficiary') === 0) return 'beneficiary';
      if (key.indexOf('insured') === 0) return 'insured';
      return 'signer';
    }
    function nameForPerson(p) {
      if (p === 'contractor') return cName;
      if (p === 'beneficiary') return beneficiaryName;
      if (p === 'insured') return cust.name;
      return signerName;
    }
    function sigForPerson(p) {
      if (p === 'contractor') return contractorSig;
      if (p === 'beneficiary') return beneficiarySig;
      if (p === 'insured') return insuredSig;
      return signerSig;
    }

    // 진단명 칸이 없는 양식(현대해상)은 치료경위에 함께 기재한다.
    // tpl.detailDiagnosisLabel === '' 이면 접두어 없이 진단명만 앞에 붙인다(v1.14.1 현대해상).
    let detailText = incident.detail;
    if (incident.diagnosis && !tpl.fields.diagnosis) {
      const diagLabel = tpl.detailDiagnosisLabel == null ? '[진단명] ' : tpl.detailDiagnosisLabel;
      detailText = diagLabel + incident.diagnosis + (detailText ? ' · ' + detailText : '');
    }

    /* 칸을 채울지 결정하는 조건 (when)
       separate : 계약자가 피보험자와 다를 때만 (법정대리인·수익자 칸)
       under14  : 피보험자가 만 14세 미만이고 계약자가 다른(=법정대리인) 때만 */
    const separateParty = !sameParty;
    const under14Party = separateParty && insuredIsUnder14();
    const skipByWhen = (f) => {
      if (!f || !f.when) return false;
      if (f.when === 'separate') return !separateParty;
      if (f.when === 'under14') return !under14Party;
      return false;
    };

    // 배경 덮기(안내문구 위에 기재하는 칸) — 쓰지 않는 칸(when)의 덮개는 건너뛴다
    Object.keys(tpl.fields).forEach((k) => {
      const f = tpl.fields[k];
      if (!f.cover) return;
      if (skipByWhen(f)) return;
      const page = pageAt(f);
      page.drawRectangle({
        x: f.cover.x, y: page.getHeight() - f.cover.y - f.cover.h, width: f.cover.w, height: f.cover.h,
        color: rgb(1, 1, 1)
      });
    });

    // 필드 기재
    for (const key of Object.keys(tpl.fields)) {
      const f = tpl.fields[key];
      if (isSignKey(key)) continue;
      // 계약자·법정대리인 전용 칸 — 본인 청구(동일)면 비워 둔다
      if (skipByWhen(f)) continue;
      // 부서명·하시는 일·주소·회사명은 선택한 경우에만 기재
      if ((tpl.optionalFields || []).indexOf(key) >= 0 && !opt.include[key]) continue;
      // 보상안내 받으실 분 휴대전화 — 보험계약자·피보험자를 고른 경우에만 기재
      if (key === 'recipientPhone' && !recPhoneForLabel) continue;

      const page = pageAt(f);
      const baseY = page.getHeight() - f.y;

      // 한 글자씩 칸에 맞춰 기재 (주민번호 13칸 등)
      if (f.type === 'digits') {
        const src = f.from === 'phone' ? digitsOnly(cust.phone)
          : (f.from === 'recipientPhone' ? digitsOnly(recPhone)
            : (f.from === 'account' ? digitsOnly(autoAccount ? '' : $('#fAccount').value)
              : (f.from === 'contractorRrn' ? cRrnDigits
                : (f.from === 'beneficiaryRrn' ? (sameParty ? rrn : cRrnDigits) : rrn))));
        const centers = f.centers || [];
        if (!src) continue;
        // 인쇄된 '-' 로 나뉜 칸 묶음(f.groups, 예: [3,4,4])에 맞춰 한 칸씩 — 02-1234-5678 같은 10자리도 제 묶음에 (v1.14.2)
        if (Array.isArray(f.groups) && f.groups.length) {
          const parts = String(formatPhoneKR(src)).split(/\D+/).filter(Boolean);
          const span = f.groups.reduce((a, b) => a + b, 0);
          if (parts.length === f.groups.length && span <= centers.length) {
            let bi = 0;
            parts.forEach((g, gi) => {
              g.slice(0, f.groups[gi]).split('').forEach((ch, i) => {
                const w = font.widthOfTextAtSize(ch, f.size);
                page.drawText(ch, { x: centers[bi + i] - w / 2, y: baseY, size: f.size, font, color: ink });
              });
              bi += f.groups[gi];
            });
            continue;
          }
        }
        if (f.from === 'phone' && src.length !== centers.length) {
          const fallback = formatPhoneKR(cust.phone);
          const sz = fitSize(font, fallback, f.size, f.fallbackMaxWidth);
          page.drawText(fallback, { x: f.fallbackX || f.x || 0, y: baseY, size: sz, font, color: ink });
          continue;
        }
        src.split('').slice(0, centers.length).forEach((ch, i) => {
          const w = font.widthOfTextAtSize(ch, f.size);
          page.drawText(ch, { x: centers[i] - w / 2, y: baseY, size: f.size, font, color: ink });
        });
        continue;
      }
      // 인쇄된 '-' 표시를 피해 구간별로 나누어 기재 (전화번호 등)
      if (f.type === 'seg') {
        const from = f.from || 'rrn';
        const isRrn = from === 'rrn' || from === 'contractorRrn' || from === 'beneficiaryRrn';
        const segRrn = from === 'contractorRrn' ? cRrnDigits
          : (from === 'beneficiaryRrn' ? (sameParty ? rrn : cRrnDigits) : rrn);
        const src = isRrn ? (segRrn.slice(0, 6) + '-' + segRrn.slice(6))
          : (from === 'phone' ? (cust.phone || '') : String($('#fAccount').value || ''));
        // 전화번호는 하이픈 형식으로 끊어 인쇄된 '-' 자리에 맞춘다 (v1.12.6)
        const srcText = (!isRrn && from === 'phone') ? formatPhoneKR(src) : src;
        const spans = f.spans || [];
        const groups = (isRrn && segRrn.length === 13)
          ? [segRrn.slice(0, 6), segRrn.slice(6)]
          : String(srcText).split(/\D+/).filter(Boolean);
        if (groups.length === spans.length) {
          groups.forEach((g, i) => {
            const [sx, ex] = spans[i];
            const sz = fitSize(font, g, f.size, (ex - sx) - 1);
            page.drawText(g, { x: (sx + ex) / 2 - font.widthOfTextAtSize(g, sz) / 2, y: baseY, size: sz, font, color: ink });
          });
        } else {
          const fb = srcText;
          const sz = fitSize(font, fb, f.size, spans.length ? spans[spans.length - 1][1] - spans[0][0] - 2 : f.maxWidth);
          page.drawText(fb, { x: spans.length ? spans[0][0] + 1 : (f.x || 0), y: baseY, size: sz, font, color: ink });
        }
        continue;
      }
      if (key === 'accidentDate') {
        const p = f.parts || {};
        const putDate = (s, tgt) => {
          if (!s || tgt == null) return;
          if (Array.isArray(tgt)) {
            const v = String(s).padStart(tgt.length, '0');
            v.split('').slice(0, tgt.length).forEach((ch, i) => {
              const w = font.widthOfTextAtSize(ch, f.size);
              page.drawText(ch, { x: tgt[i] - w / 2, y: baseY, size: f.size, font, color: ink });
            });
          } else {
            const w = font.widthOfTextAtSize(s, f.size);
            page.drawText(s, { x: f.align === 'right' ? tgt - w : tgt - w / 2, y: baseY, size: f.size, font, color: ink });
          }
        };
        putDate(f.yearDigits === 2 ? dateParts.y.slice(2) : dateParts.y, p.year);
        putDate(String(Number(dateParts.m)), p.month);
        putDate(String(Number(dateParts.d)), p.day);
        if (dateParts.h && p.hour != null) putDate(String(Number(dateParts.h)), p.hour);
        if (dateParts.mi && p.minute != null) putDate(String(Number(dateParts.mi)), p.minute);
        continue;
      }
      if (key.indexOf('writeDate') === 0) {
        const p = f.parts || {};
        const putDate = (s, tgt) => {
          if (!s || tgt == null) return;
          if (Array.isArray(tgt)) {
            const v = String(s).padStart(tgt.length, '0');
            v.split('').slice(0, tgt.length).forEach((ch, i) => {
              const w = font.widthOfTextAtSize(ch, f.size);
              page.drawText(ch, { x: tgt[i] - w / 2, y: baseY, size: f.size, font, color: ink });
            });
          } else {
            const w = font.widthOfTextAtSize(s, f.size);
            page.drawText(s, { x: f.align === 'right' ? tgt - w : tgt - w / 2, y: baseY, size: f.size, font, color: ink });
          }
        };
        // 5페이지 작성일은 양식에 '20'이 인쇄되어 있어 2자리 연도만 넣는다
        putDate(f.yearDigits === 2 ? writeDate[0].slice(2) : writeDate[0], p.year);
        putDate(String(Number(writeDate[1])), p.month);
        putDate(String(Number(writeDate[2])), p.day);
        continue;
      }
      if (key === 'detail') {
        const size = f.size || 10;
        const lines = wrapText(font, detailText || '', size, f.maxWidth || 400);
        lines.slice(0, f.lines || 2).forEach((ln, i) => {
          page.drawText(ln, { x: f.x, y: page.getHeight() - (f.y + i * (f.lineHeight || 11)), size, font, color: ink });
        });
        continue;
      }

      let val = values[key];
      // contractorRelationH·beneficiaryName5·insuredNameH 처럼 페이지 표시가 붙은 칸은 기본 이름으로 찾는다
      if (val == null) {
        const base = key.replace(/[A-Z]$/, '').replace(/\d+$/, '');
        if (base !== key && values[base] != null) val = values[base];
      }
      if (val == null && /Name/.test(key)) val = nameForPerson(personOfKey(key));
      if (!val) continue;
      // 병원명/진료과가 나뉜 칸: '병원명 진료과'를 공백 기준으로 나누어 기재
      if (f.dept) {
        const sp = val.lastIndexOf(' ');
        const head = sp > 0 ? val.slice(0, sp) : val;
        const tail = sp > 0 ? val.slice(sp + 1) : '';
        const hs = fitSize(font, head, f.size || 10, f.maxWidth);
        page.drawText(head, { x: f.x, y: baseY, size: hs, font, color: ink });
        if (tail) {
          const d = f.dept;
          const ds = fitSize(font, tail, d.size || (f.size || 10), d.maxWidth);
          page.drawText(tail, { x: d.x, y: page.getHeight() - (d.y == null ? f.y : d.y), size: ds, font, color: ink });
        }
        continue;
      }
      let size = f.size || 10;
      size = fitSize(font, val, size, f.maxWidth);
      // align:'center' + cx — 칸의 가로 중심에 맞춰 적는다 (메리츠 4p 성명 등)
      let tx = f.x == null ? 0 : f.x;
      if (f.align === 'center' && f.cx != null) tx = f.cx - font.widthOfTextAtSize(val, size) / 2;
      page.drawText(val, { x: tx, y: baseY, size, font, color: ink });
    }

    // 체크 표시 — 좌표는 [x, y] 또는 { x, y, page, size } (page는 0부터)
    const drawCheck = (pos, size) => {
      if (!pos) return;
      const obj = !Array.isArray(pos);
      const pageMark = obj && pos.page != null ? doc.getPage(pos.page) : firstPage;
      const cx = obj ? pos.x : pos[0];
      const cy = obj ? pos.y : pos[1];
      const sz = (obj && pos.size) ? pos.size : (Array.isArray(pos) && pos[2] ? pos[2] : (size || tpl.checkSize || 11));
      if (tpl.checkCenter) {
        const vw = font.widthOfTextAtSize('V', sz);
        pageMark.drawText('V', { x: cx - vw / 2, y: pageMark.getHeight() - cy - sz * 0.35, size: sz, font, color: mark });
      } else {
        pageMark.drawText('V', { x: cx, y: pageMark.getHeight() - cy, size: sz, font, color: mark });
      }
    };
    Object.keys(state.claims).forEach((group) => {
      const set = state.claims[group];
      const vals = Array.isArray(set) ? set : (set ? [set] : []);
      const map = (tpl.checks || {})[group] || {};
      vals.forEach((v) => {
        const key = resolveCheckValue(tpl, group, v);
        drawCheck(key ? map[key] : null);
      });
    });

    // 보상안내 받으실 분(보험계약자 / 피보험자 / 기타)
    const RECIPIENT_LABEL = { contractor: '보험계약자', insured: '피보험자', other: '기타' };
    (opt.recipient || []).forEach((k) => {
      drawCheck(((tpl.checks || {}).recipient || {})[RECIPIENT_LABEL[k]]);
    });

    // 보상안내 방법(문자메시지·e-mail·팩스·유선·우편) — 양식에 notify 칸이 있는 보험사만 (v1.12.3)
    const notifyMap = (tpl.checks || {}).notify || {};
    const notifySel = (opt.notify && opt.notify.length) ? opt.notify : Object.keys(notifyMap).slice(0, 1);
    notifySel.forEach((v) => {
      const key = resolveCheckValue(tpl, 'notify', v);
      drawCheck(key ? notifyMap[key] : null);
    });

    // 4. 보험금 받으실 계좌 — 자동이체계좌 요청을 고른 경우에만 체크
    if (autoAccount) {
      drawCheck(((tpl.checks || {}).accountType || {})['자동이체']);
    }

    // 상세 동의서 '동의함' 체크 (2~5페이지)
    (tpl.consentChecks || []).forEach((block) => {
      if (!state.consent.all || state.consent.groups[block.group] === false) return;
      const page = doc.getPage(block.page);
      const size = block.size || 11;
      block.boxes.forEach((box) => {
        const cx = box[0], cy = box[1];
        const w = font.widthOfTextAtSize('V', size);
        page.drawText('V', {
          x: cx - w / 2, y: page.getHeight() - cy - size * 0.35, size, font, color: mark
        });
      });
    });

    // 서명 — 피보험자 / 계약자(법정대리인) / 수익자별로 나눠 찍는다
    // beneficiarySign·beneficiarySign5처럼 'signature' 대신 'Sign'으로 끝나는 키도 포함한다
    for (const k of Object.keys(tpl.fields)) {
      if (!isSignKey(k)) continue;
      const f = tpl.fields[k];
      if (skipByWhen(f)) continue;
      const sig = sigForPerson(personOfKey(k));
      await drawSignatureImage(doc, f, sig);
    }

    // 양식 뒤쪽 안내·예시 페이지 제외 → 1~5페이지만 남긴다
    if (Array.isArray(tpl.keepPages)) {
      for (let i = doc.getPageCount() - 1; i >= 0; i--) {
        if (tpl.keepPages.indexOf(i) < 0) doc.removePage(i);
      }
    }

    // 첨부 병합 — 양식 마지막 페이지 바로 뒤
    const A4 = [doc.getPage(0).getWidth(), doc.getPage(0).getHeight()];
    for (let i = 0; i < state.attachments.length; i++) {
      const a = state.attachments[i];
      const bytes = await readFileBytes(a.file);
      if (a.kind === 'pdf') {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = await doc.copyPages(src, src.getPageIndices());
        pages.forEach((p) => doc.addPage(p));
      } else {
        let img = null;
        const isPng = /png$/i.test(a.file.type) || /\.png$/i.test(a.name);
        try {
          img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        } catch (e) {
          // HEIC·WEBP 등: 캔버스로 JPEG 변환
          const bmp = await createImageBitmap(a.file);
          const cv = document.createElement('canvas');
          cv.width = bmp.width; cv.height = bmp.height;
          cv.getContext('2d').drawImage(bmp, 0, 0);
          const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
          img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        }
        const pg = doc.addPage(A4);
        // v1.12.2 — 가로가 긴 문서(진료비 세부내역서 등)를 세로 A4 폭에 맞추면 해상도가 반 토막 났다.
        //   가로 문서는 90도 돌려 세로 A4에 꽉 채운다(모바일팩스에 사진을 직접 보낸 것과 같은 방식).
        //   여백은 팩스 인쇄 불가 영역(약 4mm)만 두고, 맨 아래 한 줄만 첨부 표시용으로 비운다.
        const M = 12, LABEL_H = 18;
        const boxW = A4[0] - M * 2, boxH = A4[1] - M - LABEL_H;
        if (img.width > img.height * 1.02) {
          const sc = Math.min(boxW / img.height, boxH / img.width);
          const dw = img.width * sc, dh = img.height * sc;   // 90도 돌면 dw=페이지 세로, dh=페이지 가로
          pg.drawImage(img, {
            x: M + (boxW - dh) / 2,
            y: M + (boxH - dw) / 2 + dw,
            width: dw, height: dh,
            rotate: degrees(-90)
          });
        } else {
          const sc = Math.min(boxW / img.width, boxH / img.height);
          const dw = img.width * sc, dh = img.height * sc;
          pg.drawImage(img, { x: M + (boxW - dw) / 2, y: M + (boxH - dh) / 2, width: dw, height: dh });
        }
        pg.drawText('첨부 ' + (i + 1) + ' / ' + state.attachments.length + '  ·  ' + a.name,
          { x: M, y: 5, size: 7.5, font, color: rgb(0.45, 0.5, 0.56) });
      }
    }

    const plainBytes = await doc.save();
    const blob = new Blob([plainBytes], { type: 'application/pdf' });
    const baseName = '보험금청구서_' + tpl.insurer + '_' + cust.name + '_' + writeDate.join('') + '.pdf';
    const driveName = safeFile(claimFileBase(cust, tpl) + '.pdf');

    /* v1.13.0 — 드라이브 보관용 잠금본.
       📤 팩스·공유용은 예전처럼 비밀번호 없는 평문 그대로 두고,
       ☁️ 드라이브 저장·🔒 잠금 저장에는 열기 비밀번호를 건 PDF를 따로 만든다.
       암호화는 pdf-lib 로 만든 바이트에 브라우저 안에서만 건다(외부 전송 없음).
       원본 구조·글꼴·서명은 그대로 두고 암호화만 더하는 방식(RC4-128, PDF 표준 /V 2 /R 3)이다. */
    let lockBlob = null;
    let lockName = '';
    const pdfPw = pdfPassword();
    if (pdfPw && window.PDFEncryptLite) {
      try {
        const lockBytes = await PDFEncryptLite.encryptPDF(plainBytes, pdfPw, {
          ownerPassword: pdfPw + '#cm',
          allowPrinting: true,
          allowFillingForms: true,
          allowCopying: false,
          allowModifying: false
        });
        lockBlob = new Blob([lockBytes], { type: 'application/pdf' });
        lockName = driveName;
      } catch (e) {
        console.warn('PDF 잠금에 실패했습니다 — 이번에는 평문으로 저장합니다.', e);
        lockBlob = null;
        lockName = '';
      }
    }
    return {
      blob, name: safeFile(baseName), pages: doc.getPageCount(), bytes: plainBytes.length,
      lockBlob, lockName, driveName, pdfPw: lockBlob ? pdfPw : ''
    };
  }

  /* ---------------- PDF 열기 비밀번호 · 드라이브 저장 (v1.13.0) ---------------- */
  /* 열기 비밀번호는 기기 설정값을 쓰되 비어 있으면 항상 기본값 552300 */
  function pdfPassword() {
    const p = String((state.settings && state.settings.pdfPw) || DEFAULT_PDF_PW).replace(/\s+/g, '');
    return p || DEFAULT_PDF_PW;
  }

  /* 드라이브 보관 파일명: YYYYMMDD_피보험자이름_보험사.pdf — 날짜는 사고일, 없으면 오늘 (v1.13.0) */
  function claimFileBase(cust, tpl) {
    const el = $('#fAccidentDate');
    const acc = digitsOnly(normDateKeep(el ? el.value : ''));
    const ymd = acc.length >= 8 ? acc.slice(0, 8) : digitsOnly(todayISO());
    const name = String((cust && cust.name) || '고객').trim();
    const ins = String((tpl && (tpl.shortName || tpl.insurer)) || '보험사').trim();
    return ymd + '_' + name + '_' + ins;
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const s = String(fr.result || '');
        const i = s.indexOf(',');
        resolve(i >= 0 ? s.slice(i + 1) : s);
      };
      fr.onerror = () => reject(fr.error || new Error('PDF 파일을 읽지 못했습니다.'));
      fr.readAsDataURL(blob);
    });
  }

  /* ---------------- 발행 ---------------- */
  async function generate() {
    const btn = $('#btnGenerate');
    const tpls = selectedTemplates();
    if (!tpls.length) { toast('보험사를 선택하세요.'); go(1); return; }
    if (!currentCustomer()) { toast('고객을 선택하세요.'); go(2); return; }
    if (!isUnlocked()) {
      ensureUnlocked(generate);
      return;
    }
    const sameParty = state.opts.contractorSame !== false;
    if (!sameParty) {
      const cd = contractorData();
      if (!cd.name) { toast('계약자 성명을 입력하세요.'); go(2); return; }
      if (cd.rrn.length !== 13) toast('계약자 주민등록번호가 없어 계약자 주민번호 칸은 비워 둡니다.', 3200);
      if (!state.signature2) toast('계약자 서명이 비어 있어 이름으로 대신 채웁니다.', 3000);
    }
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = '⏳ 만드는 중…';
    clearResults();
    try {
      const made = [];
      for (let i = 0; i < tpls.length; i++) {
        const tpl = tpls[i];
        btn.textContent = tpls.length > 1
          ? '⏳ ' + (i + 1) + '/' + tpls.length + ' ' + (tpl.shortName || tpl.insurer) + ' 만드는 중…'
          : '⏳ 만드는 중…';
        const out = await buildPdf(tpl);
        out.tpl = tpl;
        out.url = URL.createObjectURL(out.blob);
        out.rec = recordClaim(out, tpl);
        made.push(out);
      }
      state.results = made;
      state.result = made[0];
      state.pdfBlob = made[0].blob;
      state.pdfName = made[0].name;
      if (!sameParty) rememberContractor(currentCustomer());   // 피보험자별 직전 계약자 저장
      renderResults();
      $('#resultBox').classList.remove('hidden');
      $('#driveStatus').textContent = '';
      renderFaxBox();
      const autoSave = $('#chkSheetAuto') ? $('#chkSheetAuto').checked : (state.settings.sheetAuto !== false);
      $('#resultBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast(made.length > 1
        ? made.length + '개 보험사 청구서를 만들었습니다. 청구이력에 자동 저장했습니다.'
        : '청구서 PDF를 만들었습니다. 청구이력에 자동 저장했습니다.', 2600);
      if (sheetConnected() && autoSave) {
        const note = $('#sheetSaveNote');
        for (let i = 0; i < made.length; i++) {
          if (made.length > 1 && note) note.textContent = '☁️ 구글 시트에 저장하는 중… (' + (i + 1) + '/' + made.length + ') ' + (made[i].tpl.shortName || made[i].tpl.insurer);
          await saveClaimToSheet(made[i], made[i].rec, made[i].tpl);
        }
        if (made.length > 1 && note) {
          const okCount = made.filter((r) => r.rec && r.rec.sheetSaved).length;
          note.textContent = okCount === made.length
            ? '✅ 시트에 보험사별로 ' + made.length + '건 기록했습니다 · 고객정보 1건 갱신'
            : '⚠️ 시트 기록 ' + okCount + '/' + made.length + '건만 성공했습니다. 각 카드의 [시트에 기록 저장]을 다시 눌러 주세요.';
        }
        updateCardSheetButtons();
      }
      // v1.13.0 — 드라이브 ‘보험금 청구’ 폴더에도 잠금본을 자동으로 올린다
      if (sheetConnected() && state.settings.driveAuto !== false && driveSaveSupported()) {
        for (let i = 0; i < made.length; i++) await uploadResultToDrive(i, null);
      }
    } catch (e) {
      console.error(e);
      toast('생성 실패: ' + (e.message || e));
      if (state.results.length) { renderResults(); $('#resultBox').classList.remove('hidden'); }
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  /* ---------------- 발행 결과 (보험사별 카드) ---------------- */
  function clearResults() {
    state.results.forEach((r) => { if (r.url) URL.revokeObjectURL(r.url); });
    state.results = [];
    const cards = $('#resultCards');
    if (cards) cards.innerHTML = '';
    if ($('#resultBox')) $('#resultBox').classList.add('hidden');
  }

  function renderResults() {
    const list = state.results;
    const wrap = $('#resultCards');
    if (!wrap) return;
    wrap.innerHTML = '';
    const multi = list.length > 1;
    $('#resultTitle').textContent = multi
      ? '청구서 ' + list.length + '부가 완성되었습니다'
      : '청구서가 완성되었습니다';
    $('#resultMeta').textContent = multi
      ? list.map((r) => r.tpl.shortName || r.tpl.insurer).join(' · ') +
        ' · 카드마다 저장·공유·시트 기록을 바로 누를 수 있습니다.'
      : (list[0].name + ' · ' + list[0].pages + '페이지 · ' + fmtSize(list[0].bytes));
    list.forEach((r, i) => {
      if (!multi) return;   // 1곳만 골랐을 때는 예전 화면 그대로
      const t = r.tpl || {};
      const saved = !!(r.rec && r.rec.sheetSaved);
      const card = document.createElement('div');
      card.className = 'res-card';
      card.innerHTML =
        '<div class="res-top">' +
          '<div class="res-logo" style="background:' + (t.accent || '#0e7c66') + '">' +
            esc((t.insurer || '').slice(0, 2)) + '</div>' +
          '<div class="res-body"><strong>' + esc(t.shortName || t.insurer || '보험사') + '</strong>' +
            '<span class="res-file">' + esc(r.name) + '</span>' +
            '<span class="res-meta">' + r.pages + '페이지 · ' + fmtSize(r.bytes) + '</span></div>' +
        '</div>' +
        (t.fax
          ? '<div class="res-fax"><span class="res-fax-num">📠 ' + esc(t.fax) + '</span>' +
              '<button class="btn btn-ghost btn-xs" data-act="fax" data-i="' + i + '">팩스 복사</button></div>'
          : '') +
        '<div class="res-actions">' +
          '<a class="btn btn-primary btn-sm" href="' + r.url + '" download="' + esc(r.name) + '">⬇️ 다운로드</a>' +
          (r.lockBlob ? '<button class="btn btn-ghost btn-sm" data-act="lock" data-i="' + i + '">🔒 잠금 저장</button>' : '') +
          '<button class="btn btn-ghost btn-sm" data-act="preview" data-i="' + i + '">👁 미리보기</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="share" data-i="' + i + '">📤 공유(모바일팩스)</button>' +
          '<button class="btn btn-ghost btn-sm' + (r.drive && r.drive.ok ? ' is-on' : '') + '" data-act="drive" data-i="' + i + '">' +
            (r.drive && r.drive.ok ? '✅ 드라이브 저장됨' : '☁️ 드라이브 저장') + '</button>' +
          '<button class="btn btn-ghost btn-sm' + (r.mobile && r.mobile.ok ? ' is-on' : '') + '" data-act="mobile" data-i="' + i + '">' +
            (r.mobile && r.mobile.ok ? '✅ 📱 모바일 대기중' : '📱 모바일 발송용 임시저장') + '</button>' +
          '<button class="btn btn-ghost btn-sm' + (saved ? ' is-on' : '') + '" data-act="sheet" data-i="' + i + '">' +
            (saved ? '✅ 시트 저장됨' : '☁️ 시트에 기록 저장') + '</button>' +
        '</div>' +
        (r.drive && r.drive.ok
          ? '<div class="res-drive">' + esc(driveSavedText(r)) +
              (r.drive.url ? ' · <a href="' + esc(r.drive.url) + '" target="_blank" rel="noopener">드라이브에서 열기</a>' : '') +
            '</div>'
          : '');
      wrap.appendChild(card);
    });
    const dl = $('#btnDownload');
    if (dl) {
      dl.textContent = multi ? '⬇️ 전체 PDF 한 번에 저장' : '다운로드';
      dl.href = list[0].url;
      dl.download = list[0].name;
      dl.classList.toggle('btn-wide', multi);
    }
    if ($('#btnPreview')) $('#btnPreview').classList.toggle('hidden', multi);
    // 여러 보험사일 때는 카드마다 공유·시트 저장이 있으므로 하단의 1개사 전용 버튼은 감춘다
    if ($('#btnShare')) {
      $('#btnShare').classList.toggle('hidden', multi);
      $('#btnShare').textContent = '📤 공유(모바일팩스)';
    }
    if ($('#btnDrive')) $('#btnDrive').classList.toggle('hidden', multi);
    if ($('#btnMobileSave')) $('#btnMobileSave').classList.toggle('hidden', multi);
    if ($('#btnSheetSave')) $('#btnSheetSave').classList.toggle('hidden', multi);
    if ($('#btnLockSave')) $('#btnLockSave').classList.toggle('hidden', multi || !(list[0] && list[0].lockBlob));
    if ($('#driveStatus')) $('#driveStatus').textContent = '';
    if ($('#pdfPwNote')) $('#pdfPwNote').textContent = '☁️ 드라이브 저장본·🔒 잠금본은 열기 비밀번호 ' + pdfPassword() +
      ' 로 잠깁니다. 📤 공유(모바일팩스)와 📱 모바일 발송 대기 임시 파일은 팩스 앱 호환을 위해 비밀번호 없는 평문이며, 임시 파일은 보낸 뒤 바로 지웁니다.';
    updateCardSheetButtons();
    updateCardDriveButtons();
    updateCardMobileButtons();
    if ($('#mobileStatus')) $('#mobileStatus').textContent = '';
  }

  /* 카드별 [시트에 기록 저장] 버튼을 저장 상태에 맞춘다 */
  function updateCardSheetButtons() {
    const wrap = $('#resultCards');
    if (!wrap) return;
    $$('[data-act="sheet"]', wrap).forEach((btn) => {
      const r = state.results[Number(btn.dataset.i)];
      if (!r) return;
      const saved = !!(r.rec && r.rec.sheetSaved);
      btn.textContent = saved ? '✅ 시트 저장됨' : '☁️ 시트에 기록 저장';
      btn.classList.toggle('is-on', saved);
      btn.disabled = false;
    });
  }

  /* 카드별 [공유(모바일팩스)] — 그 보험사 PDF 파일을 그대로 공유 */
  async function shareResultAt(i) {
    const r = state.results[i];
    if (!r || !r.blob) { toast('먼저 청구서를 만드세요.'); return; }
    const tpl = r.tpl || {};
    const fax = tpl.fax || '';
    const faxName = tpl.shortName || tpl.insurer || '보험사';
    if (fax) {
      const ok = await copyText(fax);
      toast(ok
        ? faxName + ' : ' + fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요'
        : faxName + ' : ' + fax + ' — 복사가 안 되면 카드의 번호를 직접 입력하세요', 4200);
    }
    const file = new File([r.blob], r.name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: r.name });
      } catch (e) { /* 사용자가 취소 */ }
    } else {
      // 임베드(iframe)·PC처럼 파일 공유가 막힌 화면: 이 기기에 저장해 모바일팩스 앱에서 고르게 한다
      saveResultAt(i);
      toast('이 화면에서는 바로 공유가 안 됩니다. PDF를 이 기기에 저장했으니 모바일팩스 앱에서 파일을 골라 보내세요.', 4600);
    }
  }

  /* ---------------- 카드별 [🔒 잠금 저장] · [☁️ 드라이브 저장] (v1.13.0) ---------------- */
  /* 잠금본(열기 비밀번호가 걸린 PDF)을 이 기기에 저장 */
  function saveLockedAt(i) {
    const r = state.results[i];
    if (!r) return;
    if (!r.lockBlob) { toast('이 PDF에는 잠금본이 없습니다. 설정에서 PDF 비밀번호를 확인하세요.', 3200); return; }
    const url = URL.createObjectURL(r.lockBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = r.lockName || r.driveName || r.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('잠금본을 저장했습니다. 열기 비밀번호는 ' + (r.pdfPw || pdfPassword()) + ' 입니다.', 3600);
  }

  function driveSavedText(r) {
    if (!r || !r.drive || !r.drive.ok) return '';
    return (r.drive.replaced ? '✅ 드라이브 저장됨 (갱신) · ' : '✅ 드라이브 저장됨 · ') + (r.drive.name || '');
  }

  /* 그 보험사 PDF(잠금본)를 드라이브 ‘보험금 청구’ 폴더에 올린다. 이미 있으면 같은 이름 파일을 갱신한다. */
  async function uploadResultToDrive(i, btn) {
    const r = state.results[i];
    if (!r) return null;
    const name = (r.tpl && (r.tpl.shortName || r.tpl.insurer)) || '보험사';
    if (!sheetConnected()) {
      toast('☁️ 구글 시트(Apps Script)를 먼저 연결해야 드라이브에도 저장합니다. 같은 주소를 씁니다.', 4200);
      openSheetModal();
      return null;
    }
    if (!r.lockBlob && !r.blob) { toast('먼저 청구서를 만드세요.'); return null; }
    if (!driveSaveSupported()) {
      toast('시트 스크립트가 v' + (state.sheet.version || '?') + ' 입니다 — v1.9.0 으로 다시 배포해야 드라이브에 저장됩니다.', 4600);
    }
    const blob = r.lockBlob || r.blob;
    const fileName = r.driveName || r.lockName || r.name;
    if (btn && btn.tagName !== 'A') { btn.disabled = true; btn.textContent = '⏳ 올리는 중…'; }
    const st = $('#driveStatus');
    if (st) st.textContent = '☁️ 드라이브 ‘' + DRIVE_FOLDER + '’ 폴더에 올리는 중… ' + fileName;
    try {
      const base64 = await blobToBase64(blob);
      const res = await api.savePdf({
        name: fileName,
        base64: base64,
        customer: (r.rec && r.rec.customerName) || (currentCustomer() || {}).name || '',
        insurer: name,
        locked: !!r.lockBlob
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '드라이브 저장 실패');
      r.drive = {
        ok: true, name: res.name || fileName, url: res.url || '', fileId: res.fileId || '',
        replaced: !!res.replaced, at: new Date().toISOString()
      };
      if (st) {
        st.innerHTML = (r.drive.replaced
          ? '✅ 드라이브 ‘' + esc(DRIVE_FOLDER) + '’ 폴더의 같은 이름 파일을 갱신했습니다'
          : '✅ 드라이브 ‘' + esc(DRIVE_FOLDER) + '’ 폴더에 저장했습니다') +
          (r.drive.url ? ' · <a href="' + esc(r.drive.url) + '" target="_blank" rel="noopener">' + esc(r.drive.name) + '</a>' : '') +
          (r.lockBlob ? ' · 🔒 열기 비밀번호 ' + esc(r.pdfPw || pdfPassword()) : ' (평문)');
      }
      toast('드라이브에 저장했습니다. (' + name + ')', 2600);
      return res;
    } catch (e) {
      const msg = String((e && e.message) || e);
      const needRedeploy = /알 수 없는 요청|savePdf/i.test(msg);
      if (st) st.innerHTML = '⚠️ 드라이브 저장 실패 · ' + esc(needRedeploy
        ? 'Apps Script가 savePdf를 모릅니다 — v1.9.0 코드로 다시 배포해야 드라이브 저장이 됩니다. (☁️ 시트 설정의 안내 참고)'
        : msg + ' (인터넷·Apps Script 배포 설정을 확인하세요)');
      toast(needRedeploy ? '드라이브 저장은 Apps Script v1.9.0 재배포 뒤에 됩니다.' : '드라이브 저장에 실패했습니다.', 4400);
      return null;
    } finally {
      if (btn && btn.tagName !== 'A') btn.disabled = false;
      updateCardDriveButtons();
    }
  }

  /* 카드별 [드라이브 저장] 버튼 상태 */
  function updateCardDriveButtons() {
    const wrap = $('#resultCards');
    if (wrap) {
      $$('[data-act="drive"]', wrap).forEach((btn) => {
        const r = state.results[Number(btn.dataset.i)];
        if (!r) return;
        const saved = !!(r.drive && r.drive.ok);
        btn.textContent = saved ? '✅ 드라이브 저장됨' : '☁️ 드라이브 저장';
        btn.classList.toggle('is-on', saved);
        btn.disabled = false;
        const card = btn.closest('.res-card');
        if (card) {
          let note = card.querySelector('.res-drive');
          if (saved) {
            if (!note) { note = document.createElement('div'); note.className = 'res-drive'; card.appendChild(note); }
            note.innerHTML = esc(driveSavedText(r)) +
              (r.drive.url ? ' · <a href="' + esc(r.drive.url) + '" target="_blank" rel="noopener">드라이브에서 열기</a>' : '');
          } else if (note) {
            note.remove();
          }
        }
      });
    }
    const b = $('#btnDrive');
    if (b) {
      const r = state.results[0];
      const saved = !!(r && r.drive && r.drive.ok);
      b.textContent = saved ? '✅ 드라이브 저장됨' : '☁️ 드라이브 저장';
      b.title = saved ? '다시 누르면 같은 이름 파일을 갱신합니다' : '';
      b.classList.toggle('is-on', saved);
    }
    const lb = $('#btnLockSave');
    if (lb) {
      const r = state.results[0];
      lb.classList.toggle('hidden', state.results.length > 1 || !(r && r.lockBlob));
    }
    const nb = $('#pdfPwNote');
    if (nb) {
      nb.textContent = '☁️ 드라이브 저장본·🔒 잠금본은 열기 비밀번호 ' + pdfPassword() +
        ' 로 잠깁니다. 📤 공유(모바일팩스)와 📱 모바일 발송 대기 임시 파일은 팩스 앱 호환을 위해 비밀번호 없는 평문이며, 임시 파일은 보낸 뒤 바로 지웁니다.';
    }
  }

  /* 발행 화면 하단 [☁️ 드라이브 저장] — 아직 올리지 않은 보험사만 올린다 */
  async function saveCurrentToDrive() {
    if (!state.results.length) { toast('먼저 청구서를 만드세요.'); return; }
    const pending = state.results.map((r, i) => ({ r: r, i: i })).filter((o) => !(o.r.drive && o.r.drive.ok));
    const list = pending.length ? pending : [{ r: state.results[0], i: 0 }];   // 모두 올렸으면 첫 보험사 다시 저장(갱신)
    for (let k = 0; k < list.length; k++) await uploadResultToDrive(list[k].i, $('#btnDrive'));
  }

  /* ---------------- 📱 모바일 발송 대기 (v1.14.0) ----------------
     PC 6단계에서 만든 **평문** PDF 를 드라이브 「보험금 청구/_모바일발송대기」에 잠시 두고,
     핸드폰 상단 📱 에서 목록을 열어 모바일팩스로 넘긴 뒤 바로 지운다.
     서버에는 마스터 비밀번호·주민번호를 보내지 않는다(PDF 바이트만). */
  function accidentDateText() {
    const el = $('#fAccidentDate');
    const d = digitsOnly(normDateKeep(el ? el.value : ''));
    if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
    return el ? String(el.value || '').trim() : '';
  }

  /* 그 보험사 PDF(평문)를 임시 폴더에 올리고 대기 목록에 한 줄 적는다 */
  async function saveMobileAt(i, btn) {
    const r = state.results[i];
    if (!r) return null;
    const tpl = r.tpl || {};
    const name = tpl.shortName || tpl.insurer || '보험사';
    if (!sheetConnected()) {
      toast('☁️ 구글 시트(Apps Script)를 먼저 연결해야 폰으로 넘길 수 있습니다. 같은 주소를 씁니다.', 4200);
      openSheetModal();
      return null;
    }
    if (!mobileSaveSupported()) { toast(mobileScriptOldMsg(), 4800); return null; }
    if (!r.blob) { toast('먼저 청구서를 만드세요.'); return null; }
    const cust = currentCustomer() || {};
    const fileName = safeFile((r.driveName || r.name || '보험금청구서.pdf'));
    if (btn && btn.tagName !== 'A') { btn.disabled = true; btn.textContent = '⏳ 올리는 중…'; }
    const st = $('#mobileStatus');
    if (st) st.textContent = '📱 드라이브 「' + DRIVE_FOLDER + '/' + MOBILE_FOLDER + '」에 임시 PDF를 올리는 중… ' + fileName;
    try {
      const base64 = await blobToBase64(r.blob);
      const res = await api.saveMobile({
        name: fileName,
        base64: base64,
        customer: cust.name || (r.rec && r.rec.customerName) || '',
        insurer: name,
        fax: tpl.fax || '',
        accidentDate: accidentDateText()
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '임시저장 실패');
      r.mobile = { ok: true, id: (res.item && res.item.id) || '', name: res.name || fileName, at: new Date().toISOString(), replaced: !!res.replaced };
      if (st) {
        st.innerHTML = '✅ 📱 모바일 발송 대기에 올렸습니다 · ' + esc(fileName) +
          ' — 핸드폰에서 클레임메이트를 열고 상단 <b>📱</b> 를 누르면 보낼 수 있습니다.' +
          (res.item && res.item.fax ? ' (팩스 ' + esc(res.item.fax) + ')' : '');
      }
      toast('폰으로 넘길 준비가 됐습니다. 핸드폰 상단 📱 모바일 발송 대기에서 보내세요.', 4200);
      updateCardMobileButtons();
      refreshMobileBadge();
      return res;
    } catch (e) {
      const msg = String((e && e.message) || e);
      const needRedeploy = /알 수 없는 요청|saveMobile/i.test(msg);
      if (st) st.innerHTML = '⚠️ 임시저장 실패 · ' + esc(needRedeploy
        ? 'Apps Script가 saveMobile을 모릅니다 — v1.10.0 코드로 다시 배포해야 합니다. (☁️ 시트 설정 참고)'
        : msg + ' (인터넷·Apps Script 배포 설정을 확인하세요)');
      toast(needRedeploy ? '📱 임시저장은 Apps Script v1.10.0 재배포 뒤에 됩니다.' : '📱 임시저장에 실패했습니다.', 4400);
      return null;
    } finally {
      if (btn && btn.tagName !== 'A') btn.disabled = false;
      updateCardMobileButtons();
    }
  }

  /* 카드별 [📱 모바일 발송용 임시저장] 버튼 상태 */
  function updateCardMobileButtons() {
    const wrap = $('#resultCards');
    if (wrap) {
      $$('[data-act="mobile"]', wrap).forEach((btn) => {
        const r = state.results[Number(btn.dataset.i)];
        if (!r) return;
        const saved = !!(r.mobile && r.mobile.ok);
        btn.textContent = saved ? '✅ 📱 모바일 대기중' : '📱 모바일 발송용 임시저장';
        btn.classList.toggle('is-on', saved);
        btn.disabled = false;
      });
    }
    const b = $('#btnMobileSave');
    if (b) {
      const r = state.results[0];
      const saved = !!(r && r.mobile && r.mobile.ok);
      b.textContent = saved ? '✅ 📱 모바일 대기중' : '📱 모바일 발송용 임시저장';
      b.classList.toggle('is-on', saved);
      b.title = saved ? '다시 누르면 같은 이름의 임시 파일을 갱신합니다' : '';
    }
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || '').replace(/^data:[^,]*,/, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* 상단 📱 배지 — 대기 건수 */
  function updateMobileBadge() {
    const badge = $('#mobileBadge');
    const btn = $('#btnMobile');
    const n = (state.mobile.items || []).length;
    if (badge) {
      badge.textContent = n > 9 ? '9+' : String(n);
      badge.classList.toggle('hidden', n <= 0);
    }
    if (btn) {
      btn.classList.toggle('has-items', n > 0);
      btn.title = n > 0
        ? '📱 모바일 발송 대기 ' + n + '건 — PC에서 임시저장한 청구서를 폰에서 팩스로 보냅니다'
        : '📱 모바일 발송 대기 (PC에서 임시저장한 청구서)';
    }
  }

  async function refreshMobileBadge(force) {
    if (!sheetConnected()) { state.mobile.items = []; updateMobileBadge(); return []; }
    if (state.mobile.loading && !force) return state.mobile.items;
    state.mobile.loading = true;
    try {
      const res = await api.mobilePending();
      if (!res || !res.ok) throw new Error((res && res.error) || '목록을 읽지 못했습니다.');
      if (res.version) state.sheet.version = String(res.version);
      state.mobile.items = (res.items || []).filter((x) => x && x.id && x.name);
      state.mobile.loadedAt = Date.now();
      state.mobile.error = '';
      updateMobileBadge();
      return state.mobile.items;
    } catch (e) {
      state.mobile.error = String((e && e.message) || e);
      updateMobileBadge();
      return state.mobile.items;
    } finally {
      state.mobile.loading = false;
      if (!$('#mobileModal').classList.contains('hidden')) renderMobileList();
    }
  }

  function openMobileModal() {
    $('#mobileModal').classList.remove('hidden');
    state.mobile.openId = null;
    renderMobileList();
    refreshMobileBadge(true).then(() => renderMobileList());
  }
  function closeMobileModal() {
    $('#mobileModal').classList.add('hidden');
    state.mobile.openId = null;
  }

  function mobileItemRow(it) {
    const open = state.mobile.openId === it.id;
    const when = String(it.createdAt || '').replace('T', ' ');
    return '<div class="mob-item' + (open ? ' is-open' : '') + '" data-id="' + esc(it.id) + '">' +
      '<button type="button" class="mob-head" data-act="toggle">' +
        '<span class="mob-ins">' + esc(it.insurer || '보험사') + '</span>' +
        '<span class="mob-name">' + esc(it.customer || '') + '</span>' +
        '<span class="mob-meta">' + esc([it.accidentDate ? '사고일 ' + it.accidentDate : '', when].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="mob-chev">' + (open ? '▴' : '▾') + '</span>' +
      '</button>' +
      (open
        ? '<div class="mob-body">' +
            '<div class="mob-file">📄 ' + esc(it.name) + '</div>' +
            (it.fax
              ? '<div class="mob-fax"><b>📠 ' + esc(it.fax) + '</b>' +
                  '<button type="button" class="btn btn-ghost btn-sm" data-act="fax">번호 복사</button></div>'
              : '<p class="mini-note">보험사 팩스번호가 없습니다 — 보험사 홈페이지에서 확인하세요.</p>') +
            '<button type="button" class="btn btn-primary mob-share" data-act="share">📤 공유(모바일팩스)</button>' +
            '<button type="button" class="btn btn-ghost btn-sm mob-del" data-act="del">🗑 발송완료 · 임시파일 삭제</button>' +
            '<p class="mini-note">📤 공유가 끝나면 드라이브 임시 PDF와 이 목록에서 <b>자동으로 지웁니다</b>. 팩스번호는 공유 전에 클립보드에 복사됩니다.</p>' +
          '</div>'
        : '') +
    '</div>';
  }

  function renderMobileList() {
    const box = $('#mobileList');
    const note = $('#mobileNote');
    if (!box) return;
    box.innerHTML = '';
    if (!sheetConnected()) {
      box.innerHTML = '<div class="mob-empty">' +
        '<strong>이 기기에서 ☁️ 구글 시트를 한 번 연결해야 목록이 보입니다.</strong>' +
        '<p>PC에서 쓰는 Apps Script 웹앱 URL을 그대로 붙여넣으면 됩니다. (⚙️ 설정 또는 상단 ☁️)</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-act="connect">☁️ 연동 설정 열기</button>' +
        '</div>';
      if (note) note.textContent = '';
      return;
    }
    if (state.mobile.loading && !state.mobile.items.length) {
      box.innerHTML = '<p class="mob-loading">⏳ 대기 목록을 불러오는 중…</p>';
      return;
    }
    if (state.mobile.error && !state.mobile.items.length) {
      box.innerHTML = '<div class="mob-empty"><strong>목록을 불러오지 못했습니다</strong><p>' + esc(state.mobile.error) +
        '</p><button type="button" class="btn btn-ghost btn-sm" data-act="reload">🔄 다시 시도</button></div>';
      return;
    }
    if (!state.mobile.items.length) {
      box.innerHTML = '<div class="mob-empty"><strong>대기 중인 청구서가 없습니다.</strong>' +
        '<p>PC에서 6단계 발행 화면의 <b>📱 모바일 발송용 임시저장</b>을 누르면 여기에 나타납니다.</p></div>';
      return;
    }
    box.innerHTML = state.mobile.items.map(mobileItemRow).join('');
    if (note) {
      note.textContent = '대기 ' + state.mobile.items.length + '건 · ' +
        (state.mobile.loadedAt ? '불러온 시각 ' + new Date(state.mobile.loadedAt).toLocaleTimeString('ko-KR') : '') +
        ' · 보낸 파일은 자동으로 지워집니다.';
    }
  }

  async function deleteMobileItem(id, opts) {
    const o = opts || {};
    const res = await api.deleteMobilePending(id);
    if (!res || !res.ok) throw new Error((res && res.error) || '삭제하지 못했습니다.');
    state.mobile.items = state.mobile.items.filter((x) => x.id !== id);
    if (state.mobile.openId === id) state.mobile.openId = null;
    updateMobileBadge();
    renderMobileList();
    if (!o.silent) toast('드라이브 임시 파일과 대기 목록에서 지웠습니다.', 3000);
    return res;
  }

  async function deleteMobileItemAsk(id, btn) {
    const it = state.mobile.items.find((x) => x.id === id) || {};
    const ok = await askConfirm(
      '「' + (it.name || '임시 PDF') + '」를 지울까요?\n드라이브 임시 파일이 휴지통으로 가고 대기 목록에서도 사라집니다. (이미 팩스로 보냈다면 지워도 됩니다)',
      { title: '발송완료 · 임시파일 삭제', okText: '지우기' }
    );
    if (!ok) return;
    if (btn) { btn.disabled = true; btn.textContent = '⏳ 지우는 중…'; }
    try {
      await deleteMobileItem(id, {});
    } catch (e) {
      toast(String((e && e.message) || e), 4200);
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = '🗑 발송완료 · 임시파일 삭제'; }
    }
  }

  /* 📤 공유(모바일팩스) — Apps Script 에서 평문 PDF 를 받아 File 로 만들어 넘긴다.
     공유가 정상 종료되면 드라이브 임시 파일과 대기 행을 자동 삭제한다(보안). */
  async function shareMobileItem(id, btn) {
    const it = state.mobile.items.find((x) => x.id === id);
    if (!it) return;
    if (state.mobile.busy) { toast('지금 다른 파일을 준비하고 있습니다. 잠시만 기다려 주세요.'); return; }
    state.mobile.busy = id;
    if (btn) { btn.disabled = true; btn.textContent = '⏳ PDF 받는 중…'; }
    try {
      if (it.fax) {
        const ok = await copyText(it.fax);
        if (ok) toast((it.insurer || '보험사') + ' : ' + it.fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요', 3600);
      }
      const res = await api.mobilePdf(id);
      if (!res || !res.ok) throw new Error((res && res.error) || 'PDF를 받지 못했습니다.');
      const fname = res.name || it.name;
      const file = new File([base64ToBytes(res.base64)], fname, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fname });
        } catch (e) {
          const cancelled = e && (e.name === 'AbortError' || /cancel|취소/i.test(String(e.message || e)));
          toast(cancelled ? '공유를 취소했습니다. 임시 파일은 그대로 두었습니다.'
                          : '공유 창을 열지 못했습니다: ' + ((e && e.message) || e), 3800);
          return;
        }
        try {
          await deleteMobileItem(id, { silent: true });
          toast('📤 모바일팩스로 넘겼습니다. 드라이브 임시 파일과 대기 목록을 지웠습니다.', 4200);
        } catch (e2) {
          toast('공유는 됐습니다. 임시 파일은 지우지 못했습니다 — [발송완료·임시파일 삭제]를 눌러 주세요.', 4600);
        }
        return;
      }
      // Web Share 미지원(PC·임베드): 파일을 저장해 주고, 보낸 뒤 삭제 버튼을 쓰게 안내
      const url = URL.createObjectURL(new Blob([base64ToBytes(res.base64)], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      toast('이 화면에서는 바로 공유가 안 됩니다. PDF를 저장했으니 폰에서 보낸 뒤 [발송완료·임시파일 삭제]를 눌러 주세요.', 5200);
    } catch (e) {
      toast(String((e && e.message) || e), 4400);
    } finally {
      state.mobile.busy = '';
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = '📤 공유(모바일팩스)'; }
    }
  }

  /* 카드별 [시트에 기록 저장] — 그 보험사 건만 저장 */
  async function saveResultToSheetAt(i, btn) {
    const r = state.results[i];
    if (!r) return null;
    const name = (r.tpl && (r.tpl.shortName || r.tpl.insurer)) || '보험사';
    if (!sheetConnected()) { toast('☁️ 구글 시트를 먼저 연결하세요.'); openSheetModal(); return null; }
    if (r.rec && r.rec.sheetSaved) {
      toast(name + ' 건은 이미 시트에 기록되어 있습니다.', 2400);
      updateCardSheetButtons();
      return null;
    }
    if (btn) { btn.disabled = true; btn.textContent = '⏳ 저장 중…'; }
    const res = await saveClaimToSheet(r, r.rec, r.tpl);
    updateCardSheetButtons();
    return res;
  }

  function saveResultAt(i) {
    const r = state.results[i];
    if (!r) return;
    const a = document.createElement('a');
    a.href = r.url;
    a.download = r.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* 👁 미리보기 — 새 창이 막힌 화면(피클 미니앱·임베드)에서는 PDF 저장으로 대신한다 */
  function openPreview(url, name) {
    let w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = name || 'claim.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('이 화면에서는 바로 열 수 없어 PDF를 저장했습니다.', 3600);
  }

  async function saveAllResults(e) {
    if (state.results.length < 2) return; // 1개는 링크 기본 동작
    if (e) e.preventDefault();
    for (let i = 0; i < state.results.length; i++) {
      saveResultAt(i);
      await new Promise((r) => setTimeout(r, 420));
    }
    toast(state.results.length + '부를 저장했습니다. 브라우저가 여러 파일 저장을 물으면 허용해 주세요.', 3600);
  }

  function againWithOtherInsurer() {
    if (!state.results.length) { go(1); return; }
    go(1);
    toast('입력한 내용은 그대로입니다. 보험사를 바꿔 다시 발행하세요.', 3200);
  }

  async function sharePdf() {
    if (!state.pdfBlob) { toast('먼저 청구서를 만드세요.'); return; }
    const primary = state.results[0] || state.result;
    const tpl = (primary && primary.tpl) || state.template || {};
    if (state.results.length > 1) {
      toast((tpl.shortName || tpl.insurer || '') + ' 1부만 공유합니다. 다른 보험사는 카드의 [저장] 후 보내세요.', 3200);
    }
    const fax = tpl.fax || '';
    const faxName = tpl.shortName || tpl.insurer || '보험사';
    // 공유 창을 띄우기 전에 팩스번호를 클립보드에 복사해 바로 붙여넣을 수 있게 한다
    if (fax) {
      const ok = await copyText(fax);
      toast(ok
        ? faxName + ' : ' + fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요'
        : faxName + ' : ' + fax + ' — 복사가 안 되면 발행 화면의 번호를 직접 입력하세요', 4200);
    }
    const file = new File([state.pdfBlob], state.pdfName, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: state.pdfName });
      } catch (e) { /* 사용자가 취소 */ }
    } else {
      saveResultAt(0);
      toast('이 화면에서는 바로 공유가 안 됩니다. PDF를 이 기기에 저장했으니 모바일팩스 앱에서 파일을 골라 보내세요.', 4600);
    }
  }

  /* ---------------- 팩스번호 ---------------- */
  function copyText(text) {
    return new Promise((resolve) => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(String(text))
          .then(() => resolve(true))
          .catch(() => resolve(legacyCopy(text)));
      } else {
        resolve(legacyCopy(text));
      }
    });
  }
  function legacyCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = String(text);
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  function renderFaxBox() {
    const box = $('#faxBox');
    if (!box) return;
    // 보험사를 여러 곳 발행했으면 카드마다 팩스번호가 보이므로 큰 팩스 상자는 접는다
    if (state.results.length > 1) { box.classList.add('hidden'); return; }
    const t = (state.results[0] && state.results[0].tpl) || state.template || {};
    const name = t.shortName || t.insurer || '';
    const fax = t.fax || '';
    if (!fax) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    $('#faxInsurer').textContent = name;
    $('#faxNumber').textContent = fax;
    $('#faxNote').textContent = t.faxNote || '이 번호는 보험사 사정으로 바뀔 수 있습니다. 보내기 전 고객센터에서 확인하세요.';
  }
  async function copyFax() {
    const t = (state.results[0] && state.results[0].tpl) || state.template || {};
    const fax = t.fax || '';
    if (!fax) { toast('이 보험사의 팩스번호가 등록되어 있지 않습니다.'); return; }
    const ok = await copyText(fax);
    toast(ok ? (t.shortName || t.insurer) + ' : ' + fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요'
             : '복사가 안 되면 화면의 번호를 직접 입력하세요', 3600);
  }

  /* ---------------- 요약 ---------------- */
  const RECIPIENT_LABEL = { contractor: '보험계약자', insured: '피보험자', other: '기타' };
  const INCLUDE_LABEL = { company: '회사명', dept: '부서명', job: '하시는 일', address: '주소' };

  function consentMarkCount() {
    const on = ((state.template && state.template.consentChecks) || [])
      .filter((b) => state.consent.all && state.consent.groups[b.group] !== false);
    return {
      agree: on.filter((b) => !b.refuse).reduce((s, b) => s + b.boxes.length, 0),
      refuse: on.filter((b) => b.refuse).reduce((s, b) => s + b.boxes.length, 0)
    };
  }

  function consentMarkText(mk) {
    if (!mk.agree && !mk.refuse) return '체크하지 않음';
    const parts = [];
    if (mk.agree) parts.push('동의함 ' + mk.agree + '곳');
    if (mk.refuse) parts.push('동의하지 않음 ' + mk.refuse + '곳');
    return parts.join(' · ') + ' 체크';
  }

  function renderSummary() {
    const c = currentCustomer();
    const tpls = selectedTemplates();
    const t = tpls[0] || state.template;
    const multi = tpls.length > 1;
    const cov = state.claims.claimCoverage;
    const covText = (Array.isArray(cov) ? cov : (cov ? [cov] : [])).map((v) => CHIP_LABEL[v] || v).join(', ') || '—';
    const recText = (state.opts.recipient || []).map((k) => RECIPIENT_LABEL[k]).join(', ') || '—';
    const incKeys = Object.keys(state.opts.include).filter((k) => state.opts.include[k]);
    const incText = mergedOptionalFields().length
      ? (incKeys.length ? incKeys.map((k) => INCLUDE_LABEL[k]).join(', ') : '회사·부서·직업·주소 생략')
      : '해당 없음';
    const signText = (!state.signature && !state.signature2)
      ? '미등록'
      : (state.opts.contractorSame !== false
        ? '피보험자 = 계약자·수익자 (같은 서명)'
        : ((state.signature ? '피보험자 서명' : '피보험자 서명 없음') + ' · ' + (state.signature2 ? '계약자 서명' : '계약자 이름 서명')));
    const markCount = consentMarkCount();
    let rows = [
      ['보험사', multi
        ? selectedNames().join(' · ') + ' (' + tpls.length + '곳)'
        : (t ? t.insurer + ' · ' + t.title : '—')],
      ['고객', c ? c.name + ' (' + maskRrn(isUnlocked() ? rrnOf(c) : '') + ')' : '—'],
      ['계약자·수익자', state.opts.contractorSame === false
        ? ((contractorData().name || '미입력') + (contractorData().relation ? ' (' + contractorData().relation + ')' : '') +
           (contractorData().rrn.length === 13 ? '' : ' · 주민번호 없음'))
        : (c ? c.name + ' (본인)' : '—')],
      ['사고일', ($('#fAccidentDate').value || '—') + ($('#fAccidentTime').value ? ' ' + $('#fAccidentTime').value : '')],
      ['청구 담보', covText],
      ['보상안내 받으실 분', recText],
      ['받으실 분 성명·연락처', (function () {
        const n = ($('#fRecipientName') ? $('#fRecipientName').value.trim() : '');
        const p = ($('#fRecipientPhone') ? $('#fRecipientPhone').value.trim() : '');
        return (n || p) ? ((n || '성명 없음') + (p ? ' · ' + p : ' · 연락처 없음')) : '—';
      })()]
    ];
    if (mergedNotifyMethods().length) {
      rows.push(['보상안내 방법', (state.opts.notify || []).map((v) => CHIP_LABEL[v] || v).join(' · ') || '—']);
    }
    rows = rows.concat([
      ['수령 계좌', state.opts.accountMode === 'auto' ? '자동이체계좌 요청' : '계좌 직접 입력'],
      ['1페이지 기재', incText],
      ['서명', signText],
      ['상세 동의서', multi
        ? (state.consent.all ? '보험사별 동의함 체크' : '체크하지 않음')
        : consentMarkText(markCount)],
      ['첨부', state.attachments.length ? state.attachments.length + '건' : '없음'],
      ['서류 체크', (function () {
        const st = docCheckStatus();
        if (!st.req.length) return '해당 없음';
        return st.missing.length
          ? '필수 ' + st.req.length + '건 중 ' + st.missing.length + '건 미첨부'
          : (st.done.length === st.req.length
            ? '필수 ' + st.req.length + '건 모두 준비'
            : '필수 ' + st.done.length + '건 준비 · ' + (st.req.length - st.done.length) + '건 해당없음');
      })()],
      ['출력 구성', multi
        ? '보험사별 청구서 ' + tpls.length + '부' + (state.attachments.length ? ' + 첨부 ' + state.attachments.length + '건' : '')
        : (t && t.keepPages ? t.keepPages.length + '페이지' : '—') +
          (state.attachments.length ? ' + 첨부 ' + state.attachments.length + '건' : '')]
    ]);
    $('#summaryBox').innerHTML = rows.map((r) =>
      '<div class="summary-row"><span>' + r[0] + '</span><b>' + esc(r[1]) + '</b></div>').join('');
    renderSheetSaveBox();
  }

  /* ---------------- 1페이지 기재 옵션 / 동의서 ---------------- */
  function initConsentForTemplate() {
    state.consent = { all: true, groups: {} };
    ((state.template && state.template.consentChecks) || []).forEach((b) => {
      state.consent.groups[b.group] = true;
    });
    renderConsent();
    const box = $('#includeBox');
    if (box) box.classList.toggle('hidden', !mergedOptionalFields().length);
  }

  function renderConsent() {
    const box = $('#chipsConsent');
    const wrap = $('#consentBox');
    const blocks = (state.template && state.template.consentChecks) || [];
    if (!box || !wrap) return;
    if (!blocks.length) { wrap.classList.add('hidden'); return; }
    wrap.classList.remove('hidden');
    box.innerHTML = '';
    const seen = {};
    blocks.forEach((b) => {
      if (seen[b.group]) return;
      seen[b.group] = true;
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.dataset.group = b.group;
      btn.textContent = b.label || b.group;
      btn.addEventListener('click', () => {
        const on = state.consent.groups[b.group] !== false;
        state.consent.groups[b.group] = !on;
        if (!on) state.consent.all = true;
        syncConsentUI();
      });
      box.appendChild(btn);
    });
    syncConsentUI();
  }

  function syncConsentUI() {
    const master = $('#chkConsentAll');
    if (master) master.checked = !!state.consent.all;
    $$('#chipsConsent .chip').forEach((c) => {
      const g = c.dataset.group;
      const on = state.consent.all && state.consent.groups[g] !== false;
      c.classList.toggle('on', on);
      c.classList.toggle('off', !on);
      c.disabled = !state.consent.all;
    });
    const hint = $('#consentHint');
    if (hint) hint.textContent = state.consent.all
      ? consentMarkText(consentMarkCount()) + ' 표시가 찍힙니다.'
      : '동의 체크 없이 발행합니다.';
    if (state.step === 6 && $('#summaryBox')) renderSummary();
  }

  function renderRecipient() {
    $$('#chipsRecipient .chip').forEach((b) => {
      b.classList.toggle('on', (state.opts.recipient || []).indexOf(b.dataset.value) >= 0);
    });
    const other = (state.opts.recipient || []).indexOf('other') >= 0;
    const relWrap = $('#recipientRelationWrap');
    if (relWrap) relWrap.classList.toggle('hidden', !other);
    syncRecipientFields('soft');
  }

  /* ---------------- 보상안내 받으실 분 — 이름·연락처 (v1.12.3) ----------------
     고른 사람(보험계약자·피보험자)의 이름·연락처를 자동으로 채우고, 기타면 직접 입력한다.
     직접 고친 값은 지키고, 선택이 바뀌면 새로 고른 분의 값으로 다시 채운다. */
  function recipientAutoValue() {
    const arr = state.opts.recipient || [];
    const cust = currentCustomer();
    const same = state.opts.contractorSame !== false;
    const c = contractorData();
    const cName = same ? ((cust && cust.name) || '') : (c.name || (cust && cust.name) || '');
    const cPhone = (state.contractor && state.contractor.phone) || (cust && cust.phone) || '';
    const first = arr[0];
    if (first === 'contractor') return { name: cName, phone: cPhone };
    if (first === 'insured') return { name: (cust && cust.name) || '', phone: (cust && cust.phone) || '' };
    return { name: '', phone: '' };   // 기타이거나 아무도 고르지 않음 — 직접 입력
  }

  function syncRecipientFields(mode) {
    const nameEl = $('#fRecipientName');
    const phoneEl = $('#fRecipientPhone');
    if (!nameEl || !phoneEl) return;
    const auto = recipientAutoValue();
    const last = state.recipientAuto || { name: '', phone: '' };
    const setIf = (el, val, prev) => {
      const cur = el.value.trim();
      const manual = !!cur && cur !== prev;          // 손으로 고친 값
      if (mode === 'force' || !manual || (mode === 'toggle' && val)) el.value = val;
    };
    setIf(nameEl, auto.name, last.name);
    setIf(phoneEl, auto.phone, last.phone);
    state.recipientAuto = auto;
    if (state.step === 6) renderSummary();
  }

  function toggleRecipient(v) {
    const arr = (state.opts.recipient || []).slice();
    const i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    state.opts.recipient = arr;
    renderRecipient();
    syncRecipientFields('toggle');
    if (state.step === 6) renderSummary();
  }

  /* ---------------- 보상안내 방법(안내방법) — 양식에 notify 칸이 있는 보험사만 (v1.12.3) ---------------- */
  function mergedNotifyMethods() {
    const seen = {};
    const out = [];
    selectedTemplates().forEach((t) => {
      Object.keys(((t.checks || {}).notify) || {}).forEach((k) => {
        const lab = CHIP_LABEL[k] || k;
        if (seen[lab]) return;
        seen[lab] = true;
        out.push(k);
      });
    });
    return out;
  }

  function renderNotify() {
    const box = $('#chipsNotify');
    const wrap = $('#notifyBox');
    if (!box || !wrap) return;
    const methods = mergedNotifyMethods();
    wrap.classList.toggle('hidden', !methods.length);
    box.innerHTML = '';
    methods.forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.value = v;
      b.textContent = CHIP_LABEL[v] || v;
      b.addEventListener('click', () => toggleNotify(v));
      box.appendChild(b);
    });
    syncNotifyUI();
  }

  function syncNotifyUI() {
    $$('#chipsNotify .chip').forEach((b) => {
      b.classList.toggle('on', (state.opts.notify || []).indexOf(b.dataset.value) >= 0);
    });
  }

  function toggleNotify(v) {
    const arr = (state.opts.notify || []).slice();
    const i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
    state.opts.notify = arr;
    syncNotifyUI();
    if (state.step === 6) renderSummary();
  }

  function setAccountMode(mode) {
    state.opts.accountMode = mode;
    $$('#chipsAccount .chip').forEach((b) => b.classList.toggle('on', b.dataset.value === mode));
    const box = $('#accountFields');
    if (box) box.classList.toggle('hidden', mode === 'auto');
    if (state.step === 6) renderSummary();
  }

  function initOptionsUI() {
    renderRecipient();
    renderNotify();
    setAccountMode(state.opts.accountMode);
    $$('#includeBox input[type=checkbox]').forEach((cb) => {
      cb.checked = !!state.opts.include[cb.dataset.k];
      const inp = $('#f' + cb.dataset.k.charAt(0).toUpperCase() + cb.dataset.k.slice(1));
      if (inp) inp.disabled = !cb.checked;
    });
    renderContractorUI();
    const ca = $('#chkConsentAll');
    if (ca) ca.checked = !!state.consent.all;
  }

  /* ---------------- 내비게이션 ---------------- */
  /* 화면 탭(청구 대기 / 새 청구서) 상태를 맞춘다 — v1.17.0 */
  function syncViewTabs() {
    const on = sheetConnected();
    const tabs = $('#viewTabs');
    if (tabs) tabs.classList.toggle('hidden', !on);
    $$('#viewTabs [data-vtab]').forEach((b) => b.classList.toggle('on', b.dataset.vtab === state.view));
    document.body.classList.toggle('view-queue', state.view === 'queue' && on);
  }

  /* 화면 전환 — queue: 청구 대기 / claim: 청구서 작성 */
  function setView(view) {
    const next = (view === 'claim') ? 'claim' : 'queue';
    if (next === 'queue' && !sheetConnected()) {
      // 시트 연결이 없으면 대기 목록 자체가 없으니 작성 화면을 보여 준다
      state.view = 'claim';
      syncViewTabs();
      go(state.step || 1);
      return;
    }
    state.view = next;
    syncViewTabs();
    if (next === 'queue') {
      renderQueue();
      loadQueue(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      go(state.step || 1);
    }
  }

  function go(step) {
    state.step = Math.max(1, Math.min(6, step));
    state.view = 'claim';
    syncViewTabs();
    $$('.panel').forEach((p) => p.classList.toggle('active', Number(p.dataset.panel) === state.step));
    $$('.step').forEach((s) => {
      const n = Number(s.dataset.step);
      s.classList.toggle('active', n === state.step);
      s.classList.toggle('done', n < state.step);
    });
    $('#btnPrev').disabled = state.step === 1;
    $('#btnNext').classList.toggle('btn-ghost', state.step === 6);
    if (state.step === 6) renderSummary();
    if (state.step === 1 || state.step === 2) {
      renderQueue();                    // 탭 배지 숫자만 갱신 (목록은 대기 화면에서 보입니다)
      if (state.step === 2) loadQueue(false);
    }
    const qb = $('#claimQueue');
    if (qb) qb.classList.toggle('hidden', state.view !== 'queue' || !sheetConnected());
    renderQueueClaimBar();
    if (state.step === 2) { renderCustomers(); renderContractorUI(); ensureSheetCustomersLoaded(); }
    if (state.step === 1) renderInsurers();
    if (state.step === 5) renderDocCheck();
    if (state.step === 4) {
      renderPartyLine();
      pad.resize();
      if (state.opts.contractorSame === false) setTimeout(() => pad2.resize(), 60);
    }
    updateNextState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateNextState() {
    const btn = $('#btnNext');
    let ok = true;
    if (state.step === 1) ok = selectedTemplates().length > 0;
    if (state.step === 2) ok = !!state.selectedId;
    if (state.step === 6) ok = true;
    btn.disabled = !ok;
    btn.textContent = state.step === 6 ? '처음으로' : '다음';
  }

  function next() {
    if (state.step === 1 && !selectedTemplates().length) { toast('보험사를 선택하세요.'); return; }
    if (state.step === 2 && !state.selectedId) { toast('고객을 선택하세요.'); return; }
    if (state.step === 6) { go(1); return; }
    if (state.step === 5 && !state.attachments.length) {
      // 첨부 없이도 진행 가능(확인만)
    }
    // 계약자를 분리 입력했는데 서명을 안 그렸으면 이름으로 대신 채운다
    if (state.step === 4 && state.opts.contractorSame === false && !state.signature2) {
      pad2.typeName();
    }
    go(state.step + 1);
  }

  /* ---------------- 설정 ---------------- */
  async function openSettings() {
    $('#sMaster').value = '';
    if ($('#sPdfPw')) $('#sPdfPw').value = pdfPassword();
    if ($('#sDriveAuto')) $('#sDriveAuto').checked = state.settings.driveAuto !== false;
    if ($('#setDriveStatus')) {
      $('#setDriveStatus').textContent = sheetConnected()
        ? '연결된 시트 스크립트로 드라이브 ‘' + DRIVE_FOLDER + '’ 폴더에 잠금 PDF(열기 비밀번호 ' + pdfPassword() + ')를 저장합니다'
        : '☁️ 구글 시트(Apps Script)를 먼저 연결해야 드라이브에도 저장합니다';
    }
    $('#settingsRepo').textContent = 'github.com/preceo/insurance-claim-app';
    $('#setSheetStatus').textContent = sheetConnected()
      ? '연결됨 · 발행할 때마다 고객정보·청구이력이 자동 기록됩니다.'
      : '연결되지 않았습니다 · 고객 불러오기와 청구이력 자동 저장';
    $('#settingsModal').classList.remove('hidden');
  }
  async function saveSettings() {
    const newPass = $('#sMaster').value;
    if ($('#sPdfPw')) {
      const pw = String($('#sPdfPw').value || '').replace(/\s+/g, '');
      state.settings.pdfPw = pw || DEFAULT_PDF_PW;
      if ($('#sDriveAuto')) state.settings.driveAuto = !!$('#sDriveAuto').checked;
      store.saveSettings();
      updateCardDriveButtons();
    }
    if (newPass) {
      if (!isUnlocked()) {
        if (!verifyMaster(newPass)) { toast('기존 비밀번호가 아닙니다. 먼저 잠금을 해제하세요.'); return; }
      } else if (newPass !== state.master) {
        // 비밀번호 변경: 모든 주민번호를 새 키로 다시 암호화
        const oldPass = state.master;
        state.customers.forEach((c) => {
          const plain = crypt.dec(c.rrnEnc, oldPass);
          if (plain) c.rrnEnc = crypt.enc(plain, newPass);
        });
        store.saveCustomers();
        state.master = newPass;
        state.settings.canary = crypt.enc(CANARY_TEXT, newPass);
        store.saveSettings();
        toast('마스터 비밀번호를 변경하고 주민번호를 다시 암호화했습니다.');
        // 시트에 쌓인 암호문도 새 비밀번호로 다시 만들어야 계속 열린다 (v1.12.0)
        if (sheetConnected()) reencryptSheetWithNewMaster(oldPass, newPass);
      }
    }
    $('#settingsModal').classList.add('hidden');
  }

  /* 마스터 비밀번호를 바꾸면 시트의 암호문도 새 키로 다시 만든다.
     (예전 키로 만든 암호문은 새 비밀번호로 열리지 않으므로, 지금 옛 비밀번호를 아는 이 순간에 바꾼다)
     실패하면 시트의 기존 암호문은 옛 비밀번호로만 열린다는 것을 알린다. */
  async function reencryptSheetWithNewMaster(oldPass, newPass) {
    if (!sheetConnected() || !oldPass || !newPass) return;
    const note = $('#shMigrateNote');
    if (note) note.textContent = '시트 암호문을 새 비밀번호로 다시 만드는 중…';
    let cres;
    let hres;
    try {
      cres = await api.customers();
      if (!cres || !cres.ok) throw new Error((cres && cres.error) || '고객 목록을 읽지 못했습니다.');
      hres = await api.history(5000);
      if (!hres || !hres.ok) throw new Error((hres && hres.error) || '청구이력을 읽지 못했습니다.');
    } catch (e) {
      if (note) note.textContent = '⚠️ 시트 암호문을 새 비밀번호로 바꾸지 못했습니다 — 시트의 예전 암호문은 옛 비밀번호로만 열립니다: ' + (e.message || e);
      toast('시트 암호문은 옛 비밀번호로 남아 있습니다.', 5000);
      return;
    }
    const custRows = [];
    (cres.customers || []).forEach((c) => {
      if (!String(c.enc || '').trim()) return;
      const e = customerEncryptionOf(c, oldPass);
      if (!e.decrypted) return;
      custRows.push({
        row: c.row,
        values: e.values,
        enc: encSheetData(e.plain, newPass),
        hash: sheetKeyHash(e.plain.rrn, e.plain.phone, newPass)
      });
    });
    const histRows = [];
    (hres.history || []).forEach((h) => {
      if (!String(h.enc || '').trim()) return;
      const e = historyEncryptionOf(h, oldPass);
      if (!e.decrypted) return;
      histRows.push({ row: h.row, values: e.values, enc: encSheetData(e.plain, newPass) });
    });
    const step = 200;
    let done = 0;
    try {
      for (let i = 0; i < custRows.length; i += step) {
        if (note) note.textContent = '시트 암호문 다시 만드는 중… ' + Math.min(i + step, custRows.length) + ' / ' + custRows.length;
        const res = await api.encryptAll({ customers: custRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        done += (res.counts && res.counts.customers) || 0;
      }
      for (let i = 0; i < histRows.length; i += step) {
        const res = await api.encryptAll({ history: histRows.slice(i, i + step) });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
        done += (res.counts && res.counts.history) || 0;
      }
    } catch (e) {
      if (note) note.textContent = '⚠️ 일부만 새 비밀번호로 바뀌었습니다 (' + done + '행) — 나머지는 옛 비밀번호로 열립니다: ' + (e.message || e);
      toast('시트 암호문 일부를 새 비밀번호로 바꾸지 못했습니다.', 5000);
      state.sheet.loadedAt = '';
      state.sheet.historyAt = 0;
      return;
    }
    state.sheet.loadedAt = '';
    state.sheet.historyAt = 0;
    if (note) note.textContent = '✅ 시트 암호문 ' + done + '행을 새 비밀번호로 다시 만들었습니다.';
    if (done) toast('시트 암호문 ' + done + '행을 새 비밀번호로 다시 만들었습니다.', 4000);
  }

  function exportCustomers() {
    const data = JSON.stringify({
      exportedAt: new Date().toISOString(),
      note: '주민번호는 암호화된 상태(rrnEnc)로 내보냅니다.',
      customers: state.customers
    }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'claim-customers-' + todayISO() + '.json';
    a.click();
  }

  /* ---------------- 청구 대기 · 진행 상황 (v1.15.0) --------------
     시트 「청구대기」 탭을 읽어 첫 화면(1단계 앞)에 보여 준다.
     상태는 앱과 시트가 같은 영문 값을 쓰고, 화면에만 한글로 보인다:
       ready(시작 전) → filed(청구 완료) → reviewing(진행 중) → paid(지급 완료)
     이름·주민번호는 시트에만 있고 이 코드·공개 주소에는 남기지 않는다. */
  const QUEUE_STATES = ['ready', 'filed', 'reviewing', 'paid'];
  const QUEUE_LABEL = { ready: '시작 전', filed: '청구 완료', reviewing: '진행 중', paid: '지급 완료' };
  const QUEUE_NEXT = { ready: 'filed', filed: 'reviewing', reviewing: 'paid', paid: null };
  const QUEUE_PREV = { ready: null, filed: 'ready', reviewing: 'filed', paid: 'reviewing' };
  const QUEUE_CLASS = { ready: 's-ready', filed: 's-filed', reviewing: 's-reviewing', paid: 's-paid' };
  const QUEUE_FLAGS = { ready: 'q-badge', filed: 'q-badge st', reviewing: 'q-badge st', paid: 'q-badge paid' };
  // 보험사 이름 별칭 — 틱틱 본문에 적힌 이름을 1단계 탭의 보험사로 잇는다
  const QUEUE_ALIASES = {
    db: ['db', 'db손보', 'db손해보험', '디비'],
    kb: ['kb', 'kb손보', 'kb손해보험'],
    hyundai: ['현대', '현대해상', '현대해상화재'],
    samsung: ['삼성', '삼성화재'],
    meritz: ['메리츠', '메리츠화재'],
    hanwha: ['한화', '한화손보', '한화손해보험'],
    heungkuk: ['흥국', '흥국화재'],
    nh: ['nh', 'nh농협', '농협', 'nh농협손보', 'nh농협손해보험'],
    hana: ['하나', '하나손보', '하나손해보험'],
    lina: ['라이나', '라이나손보', '라이나손해보험'],
    yebyeol: ['예별', '예별손보', '예별손해보험']
  };
  const QUEUE_READY_LIMIT = 8;   // 시작 전 카드가 너무 많을 때 접어 두는 기준

  function queueNorm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  /* 받침에 맞는 조사 — 시작 전'으로' / 청구 완료'로' */
  function queueRo(label) {
    const t = String(label || '').trim();
    if (!t) return '로';
    const code = t.charCodeAt(t.length - 1);
    if (code < 0xac00 || code > 0xd7a3) return '로';
    return ((code - 0xac00) % 28) ? '으로' : '로';
  }

  /* '보험사' 글자(쉼표·가운뎃점 구분) → 1단계 보험사 id 목록 */
  function insurerIdsFrom(text) {
    const ids = [];
    String(text || '').split(/[,，·/|]/).forEach((raw) => {
      const token = queueNorm(raw);
      if (!token) return;
      let hit = state.templates.find((t) => t.id === token) || null;
      if (!hit) {
        hit = state.templates.find((t) => {
          const alias = QUEUE_ALIASES[t.id] || [];
          if (alias.indexOf(token) >= 0) return true;
          return queueNorm(t.shortName || '').indexOf(token) === 0 || queueNorm(t.insurer || '').indexOf(token) === 0;
        }) || null;
      }
      if (hit && ids.indexOf(hit.id) < 0) ids.push(hit.id);
    });
    return ids;
  }

  function queueCacheRead() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_CACHE);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && Array.isArray(obj.items) ? obj : null;
    } catch (e) { return null; }
  }
  function queueCacheWrite(items) {
    try {
      localStorage.setItem(LS_QUEUE_CACHE, JSON.stringify({ at: new Date().toISOString(), items: items.slice(0, 400) }));
    } catch (e) { /* 용량 초과 무시 */ }
  }
  function queueOverRead() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_OVR);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) { return {}; }
  }
  function queueOverSet(id, patch) {
    const map = queueOverRead();
    if (patch) map[id] = patch; else delete map[id];
    try { localStorage.setItem(LS_QUEUE_OVR, JSON.stringify(map)); } catch (e) { /* ignore */ }
  }

  /* ---- 앱에서 직접 등록·수정·삭제 (v1.16.0) ----
     시트에 바로 못 보낸 변경은 기기에 남겨 두고 화면에 '이 기기에만' 으로 보인다.
     다음에 목록을 새로 받을 때 조용히 다시 올려 본다. */
  function queueLocalRead() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_LOCAL);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function queueLocalWrite(items) {
    try { localStorage.setItem(LS_QUEUE_LOCAL, JSON.stringify((items || []).slice(0, 200))); } catch (e) { /* ignore */ }
  }
  function queueEditRead() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_EDIT);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) { return {}; }
  }
  function queueEditWrite(map) {
    try { localStorage.setItem(LS_QUEUE_EDIT, JSON.stringify(map || {})); } catch (e) { /* ignore */ }
  }
  function queueDelRead() {
    try {
      const raw = localStorage.getItem(LS_QUEUE_DEL);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function queueDelWrite(list) {
    try { localStorage.setItem(LS_QUEUE_DEL, JSON.stringify(list || [])); } catch (e) { /* ignore */ }
  }

  /* 시트에서 받은 목록 위에 기기에만 있는 변경을 얹는다 */
  function queueMergeLocal(items) {
    const gone = {};
    queueDelRead().forEach((d) => { if (d && d.id) gone[d.id] = 1; });
    const edits = queueEditRead();
    const out = items.filter((it) => !gone[it.id]).map((it) => {
      const patch = edits[it.id];
      if (!patch) return it;
      ['name', 'reason', 'memo', 'due'].forEach((k) => { if (patch[k] !== undefined) it[k] = patch[k]; });
      if (patch.insurers) {
        it.insurers = (Array.isArray(patch.insurers) ? patch.insurers.join(', ') : String(patch.insurers))
          .split(/[,，·/|]/).map((s) => s.trim()).filter(Boolean);
      }
      it._local = true;
      return it;
    });
    const have = {};
    out.forEach((it) => { have[it.id] = 1; });
    queueLocalRead().forEach((raw) => {
      if (!raw || !raw.id || have[raw.id]) return;
      const it = normQueueItem(raw);
      it._local = true;
      it._added = true;
      have[it.id] = 1;
      out.push(it);
    });
    return out;
  }

  /* 시트 스크립트가 v1.12.0 이상일 때만 직접 등록·수정·삭제가 된다 */
  function queueManageSupported() {
    const v = String(state.queue.version || state.sheet.version || '').trim();
    if (!v) return true;
    return versionAtLeast(v, '1.12.0');
  }

  function queueOldScriptHint() {
    return '시트 스크립트가 v' + (state.queue.version || state.sheet.version || '?') +
      ' 입니다 — v1.12.0 으로 한 번만 다시 배포하면 등록·수정·삭제가 시트에 바로 반영됩니다.';
  }
  /* 시트에는 아직 못 쓴 상태 변경이 있으면 화면에 그 값을 보인다 */
  function applyQueueOverrides(items) {
    const map = queueOverRead();
    items.forEach((it) => {
      const ov = map[it.id];
      if (!ov) return;
      if (QUEUE_STATES.indexOf(ov.state) < 0) return;
      if (ov.state !== it.state) {
        it.state = ov.state;
        it._local = true;
        if (ov.filedAt) it.filedAt = ov.filedAt;
        if (ov.paidAt) it.paidAt = ov.paidAt;
      } else {
        queueOverSet(it.id, null);   // 시트가 따라잡았으면 덮어쓴 값을 지운다
      }
    });
    return items;
  }

  function normQueueItem(p) {
    const state0 = QUEUE_STATES.indexOf(String(p.state || '')) >= 0 ? String(p.state) : 'ready';
    return {
      id: String(p.id || ('row:' + (p.row || ''))),
      row: Number(p.row || 0),
      name: String(p.name || '').trim(),
      reason: String(p.reason || '').trim(),
      insurers: String(p.insurers || '').split(/[,，·/|]/).map((s) => s.trim()).filter(Boolean),
      memo: String(p.memo || '').trim(),
      due: dayKey(p.due || ''),
      state: state0,
      created: dayKey(p.created || ''),
      source: String(p.source || '').trim(),
      filedAt: dayKey(p.filedAt || ''),
      paidAt: dayKey(p.paidAt || '')
    };
  }

  async function loadQueue(force) {
    const box = $('#claimQueue');
    if (!box) return;
    if (!sheetConnected()) {
      state.queue.items = [];
      state.queue.error = '';
      state.queue.loadedAt = 0;
      renderQueue();
      return;
    }
    if (state.queue.loading) return;
    if (!force && state.queue.loadedAt && (Date.now() - state.queue.loadedAt) < 60000) return;
    state.queue.loading = true;
    renderQueue();
    try {
      const res = await api.pending();
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 응답 오류');
      const items = queueMergeLocal(applyQueueOverrides((res.pending || []).map(normQueueItem).filter((p) => p.name || p.reason)));
      state.queue.items = items;
      state.queue.error = '';
      state.queue.version = String(res.version || '');
      state.queue.loadedAt = Date.now();
      queueCacheWrite(items);
    } catch (e) {
      state.queue.error = String(e.message || e);
      if (!state.queue.items.length) {
        const cached = queueCacheRead();
        if (cached) {
          state.queue.items = queueMergeLocal(applyQueueOverrides(cached.items.map(normQueueItem)));
          state.queue.cachedAt = cached.at || '';
        }
      }
    } finally {
      state.queue.loading = false;
      renderQueue();
    }
    // 시트에 못 보냈던 등록·수정·삭제가 있으면 조용히 다시 올려 본다 (v1.16.0)
    if (!state.queue.error) {
      queueFlush().catch(() => { /* 다음에 다시 */ });
    }
  }

  function queueDays(dateStr) {
    const key = dayKey(dateStr);
    if (!key) return null;
    const t = Date.parse(key + 'T00:00:00+09:00');
    if (isNaN(t)) return null;
    const now = new Date();
    const today = Date.parse(new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10) + 'T00:00:00+09:00');
    return Math.max(0, Math.round((today - t) / 86400000));
  }

  /* 시트에 못 보낸 등록·수정·삭제를 다시 올린다 (v1.16.0) */
  async function queueFlush() {
    if (!sheetConnected() || state.queue.error) return 0;
    if (state.queue.flushTried >= 3) return 0;
    if (!queueManageSupported()) return 0;
    const dels = queueDelRead();
    const edits = queueEditRead();
    const locals = queueLocalRead();
    if (!dels.length && !Object.keys(edits).length && !locals.length) return 0;
    let done = 0;
    // 삭제 → 수정 → 신규 순서 — 새로 넣은 건을 바로 지우는 순서가 꼬이지 않게
    for (const d of dels.slice()) {
      try {
        const res = await api.deletePending(d.id, d.row, d.name);
        if (!res || !res.ok) break;
        queueDelWrite(queueDelRead().filter((x) => !(x && x.id === d.id)));
        done += 1;
      } catch (e) { break; }
    }
    for (const id of Object.keys(edits)) {
      const p = edits[id];
      try {
        const res = await api.editPending({
          id: id, row: p.row || 0, name: p.rowName || '', reason: p.reason,
          insurers: p.insurers || [], memo: p.memo, due: p.due
        });
        if (!res || !res.ok) break;
        const m = queueEditRead(); delete m[id]; queueEditWrite(m);
        done += 1;
      } catch (e) { break; }
    }
    for (const raw of locals.slice()) {
      try {
        const res = await api.addPending(raw);
        if (!res || !res.ok) break;
        const id = String(res.id || raw.id);
        queueLocalWrite(queueLocalRead().filter((x) => !(x && (x.id === raw.id || x.id === id))));
        done += 1;
      } catch (e) { break; }
    }
    if (done) {
      state.queue.flushTried += 1;
      toast('시트에 못 보냈던 변경 ' + done + '건을 올렸습니다.');
      state.queue.loadedAt = 0;
      state.queue.loading = false;
      loadQueue(true);
    }
    return done;
  }

  /* ---------------- 청구 대기 직접 등록 · 수정 · 삭제 (v1.16.0) ---------------- */
  const QUEUE_TREAT_CHIPS = ['통원', '입원', '수술', '진단'];

  function queueFormInsurers() {
    const names = state.queue.qSel
      .map((id) => state.templates.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => t.shortName || t.insurer);
    const otherEl = $('#qInsOther');
    const other = String((otherEl && otherEl.value) || '')
      .split(/[,，·/|]/).map((s) => s.trim()).filter(Boolean)
      .filter((n) => names.indexOf(n) < 0);
    return names.concat(other);
  }

  function renderQueueChips() {
    const rbox = $('#qReasonChips');
    if (rbox) {
      rbox.innerHTML = '';
      QUEUE_TREAT_CHIPS.forEach((word) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = word;
        b.addEventListener('click', () => {
          const el = $('#qReason');
          const base = String(el.value || '').replace(/\s*(통원|입원|수술|진단)\s*$/, '').trim();
          el.value = (base ? base + ' ' : '') + word;
          el.focus();
        });
        rbox.appendChild(b);
      });
    }
    const ibox = $('#qInsurers');
    if (!ibox) return;
    ibox.innerHTML = '';
    state.templates.forEach((t) => {
      const on = state.queue.qSel.indexOf(t.id) >= 0;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (on ? ' on' : '');
      b.textContent = t.shortName || t.insurer;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.dataset.ins = t.id;
      b.addEventListener('click', () => {
        const i = state.queue.qSel.indexOf(t.id);
        if (i >= 0) state.queue.qSel.splice(i, 1);
        else state.queue.qSel.push(t.id);
        renderQueueChips();
      });
      ibox.appendChild(b);
    });
  }

  function openQueueModal(it) {
    const modal = $('#queueModal');
    if (!modal) return;
    const editing = !!it;
    state.queue.editing = it || null;
    $('#qModalTitle').textContent = editing ? '청구 대기 수정' : '청구 대기 등록';
    $('#qModalSub').textContent = editing
      ? '고객명·사유·보험사·예정일·메모를 고쳐 저장하면 시트에도 바로 반영됩니다.'
      : '고객명과 사유만 적으면 됩니다. 보험사·예정일·메모는 나중에 고쳐도 됩니다.';
    const saveBtn = $('#qSave');
    if (saveBtn) saveBtn.textContent = editing ? '저장' : '등록';
    const err = $('#qError');
    if (err) err.textContent = '';
    $('#qName').value = editing ? it.name : '';
    $('#qReason').value = editing ? it.reason : '';
    $('#qDue').value = (editing && it.due) ? it.due : '';
    $('#qMemo').value = editing ? (it.memo || '') : '';
    state.queue.qSel = editing ? insurerIdsFrom((it.insurers || []).join(',')) : [];
    $('#qInsOther').value = editing
      ? it.insurers.filter((n) => insurerIdsFrom(n).length === 0).join(', ')
      : '';
    $('#qDelete').classList.toggle('hidden', !editing);
    renderQueueChips();
    modal.classList.remove('hidden');
    setTimeout(() => { const el = $('#qName'); if (el) el.focus(); }, 40);
  }

  function closeQueueModal() {
    const modal = $('#queueModal');
    if (modal) modal.classList.add('hidden');
    state.queue.editing = null;
  }

  /**
   * 새로 넣은 건을 시트로 보낸다. 실패하면 기기 기록을 남겨 두고 '이 기기에만' 으로 보인다.
   */
  async function queueTryAdd(it) {
    if (!sheetConnected()) return false;
    try {
      const res = await api.addPending({
        id: it.id, name: it.name, reason: it.reason,
        insurers: (it.insurers || []).join(', '), memo: it.memo || '',
        due: it.due || '', state: 'ready', created: it.created || todayISO(),
        source: '앱 직접 등록'
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 저장 실패');
      const id = String(res.id || it.id);
      const row = Number(res.row || 0);
      queueLocalWrite(queueLocalRead().filter((x) => !(x && (x.id === it.id || x.id === id))));
      if (res.item) Object.assign(it, normQueueItem(res.item));
      else { it.id = id; it.row = row; }
      it._local = false;
      it._added = false;
      queueCacheWrite(state.queue.items);
      renderQueue();
      toast('청구 대기에 등록했습니다.');
      return true;
    } catch (e) {
      toast(queueManageSupported()
        ? '시트에는 아직 못 넣었습니다 — 이 기기에만 저장했어요. (' + (e.message || e) + ')'
        : queueOldScriptHint(), 4600);
      return false;
    }
  }

  async function saveQueueItem() {
    const err = $('#qError');
    const name = ($('#qName').value || '').trim();
    const reason = ($('#qReason').value || '').trim();
    const memo = ($('#qMemo').value || '').trim();
    const due = dayKey($('#qDue').value || '');
    const insurers = queueFormInsurers();
    const editing = state.queue.editing;
    // 새로 넣을 때는 고객명이 있어야 하고, 틱틱에서 온 건처럼 이름이 빈 카드를 고칠 때는 사유가 있으면 된다
    if (!name && !(editing && reason)) {
      if (err) err.textContent = '고객명을 적어 주세요.';
      $('#qName').focus();
      return;
    }
    if (err) err.textContent = '';

    /* --- 수정 --- */
    if (editing) {
      const prevName = editing.name;
      editing.name = name;
      editing.reason = reason;
      editing.insurers = insurers;
      editing.memo = memo;
      editing.due = due;
      editing._local = true;
      queueCacheWrite(state.queue.items);
      closeQueueModal();
      renderQueue();
      // 기기에만 있던 건 — 기기 기록을 고치고, 시트에 보낼 수 있으면 새로 넣어 본다
      if (editing._added) {
        queueLocalWrite(queueLocalRead().map((raw) => (raw && raw.id === editing.id
          ? Object.assign({}, raw, { name: name, reason: reason, insurers: insurers.join(', '), memo: memo, due: due })
          : raw)));
        const ok = await queueTryAdd(editing);
        if (!ok) toast('이 기기에 저장했습니다.', 2600);
        return;
      }
      const patches = queueEditRead();
      patches[editing.id] = {
        row: editing.row || 0, rowName: prevName, name: name, reason: reason,
        insurers: insurers, memo: memo, due: due, at: new Date().toISOString()
      };
      queueEditWrite(patches);
      try {
        const res = await api.editPending({
          id: editing.id, row: editing.row, name: prevName,
          reason: reason, insurers: insurers, memo: memo, due: due
        });
        if (!res || !res.ok) throw new Error((res && res.error) || '시트 저장 실패');
        const m = queueEditRead(); delete m[editing.id]; queueEditWrite(m);
        editing._local = false;
        if (res.item) Object.assign(editing, normQueueItem(res.item), { _local: false });
        queueCacheWrite(state.queue.items);
        toast('수정했습니다.');
      } catch (e) {
        toast(queueManageSupported()
          ? '시트에는 아직 못 적었습니다 — 이 기기에만 저장했어요. (' + (e.message || e) + ')'
          : queueOldScriptHint(), 4600);
      }
      renderQueue();
      return;
    }

    /* --- 새 등록 --- */
    const item = {
      id: 'app_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      row: 0, name: name, reason: reason, insurers: insurers.join(', '),
      memo: memo, due: due, state: 'ready', created: todayISO(),
      source: '앱 직접 등록', filedAt: '', paidAt: ''
    };
    const shown = normQueueItem(item);
    shown._local = true;
    shown._added = true;
    state.queue.items.unshift(shown);
    queueCacheWrite(state.queue.items);
    queueLocalWrite([item].concat(queueLocalRead()));
    closeQueueModal();
    renderQueue();
    await queueTryAdd(shown);
  }

  async function deleteQueueItem(it) {
    if (!it) return;
    const label = [it.name, it.reason].filter(Boolean).join(' · ') || '(이름 없음)';
    const ok = await askConfirm(
      '“' + label + '” 청구 대기 건을 삭제할까요?\n시트 「청구대기」 탭에서도 함께 지웁니다.',
      { title: '청구 대기 삭제', okText: '삭제', danger: true }
    );
    if (!ok) return;
    state.queue.items = (state.queue.items || []).filter((x) => x.id !== it.id);
    queueCacheWrite(state.queue.items);
    // 기기에만 있던 건이면 시트에는 없으니 기기 기록만 지운다
    if (it._added) {
      queueLocalWrite(queueLocalRead().filter((x) => !(x && x.id === it.id)));
      renderQueue();
      toast('이 기기에서 지웠습니다.');
      return;
    }
    const patches = queueEditRead();
    if (patches[it.id]) { delete patches[it.id]; queueEditWrite(patches); }
    renderQueue();
    try {
      const res = await api.deletePending(it.id, it.row, it.name);
      if (!res || !res.ok) throw new Error((res && res.error) || '시트 저장 실패');
      toast('삭제했습니다.');
      state.queue.loadedAt = 0;
      loadQueue(true);
    } catch (e) {
      const dels = queueDelRead();
      if (!dels.some((d) => d && d.id === it.id)) {
        dels.push({ id: it.id, row: it.row || 0, name: it.name || '', at: new Date().toISOString() });
        queueDelWrite(dels);
      }
      toast(queueManageSupported()
        ? '시트에서는 아직 못 지웠습니다 — 이 기기에서만 감췄어요. (' + (e.message || e) + ')'
        : queueOldScriptHint(), 4600);
      renderQueue();
    }
  }

  /* 시트 스크립트가 아직 v1.11.0 이전이라 청구 대기 액션이 없는 경우 */
  function queueScriptOld() {
    const e = String(state.queue.error || '');
    return /pending/i.test(e) && /알 수 없는 요청|Unknown|unknown|찾을 수 없|not found/i.test(e);
  }

  function queueCounts(items) {
    const c = { ready: 0, filed: 0, reviewing: 0, paid: 0 };
    items.forEach((it) => { if (c[it.state] != null) c[it.state] += 1; });
    return c;
  }

  function renderQueue() {
    const box = $('#claimQueue');
    if (!box) return;
    const connected = sheetConnected();
    const show = connected && state.view === 'queue';
    box.classList.toggle('hidden', !show);
    /* 화면 탭 · 배지 (v1.17.0) — 시트 연결이 있어야만 보인다 */
    const tabs = $('#viewTabs');
    if (tabs) tabs.classList.toggle('hidden', !connected);
    $$('#viewTabs [data-vtab]').forEach((b) => b.classList.toggle('on', b.dataset.vtab === state.view));
    document.body.classList.toggle('view-queue', show);
    const badge = $('#vtabQueueCount');
    if (badge) {
      const openItems = (state.queue.items || []).filter((it) => it.state !== 'paid');
      badge.textContent = String(openItems.length);
      badge.hidden = !openItems.length;
    }
    if (!connected) return;
    const items = state.queue.items || [];
    const counts = queueCounts(items);
    if (!show) return;   /* 작성 화면에서는 목록을 다시 그리지 않는다 */
    const sum = $('#queueSummary');
    if (sum) {
      sum.innerHTML = state.queue.loading && !items.length
        ? '<span class="qs">시트에서 불러오는 중…</span>'
        : ['ready', 'filed', 'reviewing', 'paid']
            .map((k) => '<span class="qs ' + k + '">' + QUEUE_LABEL[k] + ' <b>' + counts[k] + '</b></span>')
            .join('');
    }
    const filterBox = $('#queueFilter');
    if (filterBox) {
      const f = state.queue.filter;
      filterBox.innerHTML = [['', '전체', items.length]].concat(
        ['ready', 'filed', 'reviewing', 'paid'].map((k) => [k, QUEUE_LABEL[k], counts[k]])
      ).map((row) => '<button type="button" data-qf="' + row[0] + '" class="' + (f === row[0] ? 'on' : '') + '">' +
        row[1] + ' ' + row[2] + '</button>').join('');
    }
    const list = $('#queueList');
    if (!list) return;
    list.innerHTML = '';
    const note = $('#queueNote');

    if (!items.length && queueScriptOld()) {
      list.innerHTML = '<div class="q-empty"><strong>청구 대기를 켜려면 시트 스크립트를 한 번만 새 버전으로 배포해 주세요</strong>' +
        '시트의 Apps Script에 청구 대기 기능이 아직 없습니다.<br>' +
        '시트 → [확장 프로그램] → [Apps Script]에서 저장소의 <b>apps_script.gs</b> 내용으로 바꾼 뒤, ' +
        '[배포] → [배포 관리] → ✏️ → 버전 <b>새 버전</b> → [배포]를 누르면 이 목록이 켜집니다.</div>';
    } else if (!items.length) {
      list.innerHTML = '<div class="q-empty"><strong>대기 중인 청구가 없습니다</strong>' +
        '위의 <b>＋ 등록</b>으로 바로 넣거나, 틱틱에서 할 일 제목을 <b>이름 + 사유</b>로 적고 <b>#보험금</b> 태그를 달면 15분 안에 이 목록에 들어옵니다.<br>' +
        '예: 홍길동 갑상선 결절 통원</div>';
    } else {
      const groups = state.queue.filter ? [state.queue.filter] : ['ready', 'filed', 'reviewing', 'paid'];
      groups.forEach((st) => {
        const rows = items.filter((it) => it.state === st);
        if (!rows.length) return;
        const collapsed = st === 'paid' && !state.queue.showPaid && !state.queue.filter && rows.length > 2;
        const head = document.createElement('div');
        head.className = 'q-group-head';
        head.innerHTML = '<span>' + QUEUE_LABEL[st] + '</span><span class="n">' + rows.length + '</span>' +
          (collapsed ? '<button type="button" class="btn btn-ghost btn-xs" data-qshow="paid">펼치기</button>' : '');
        list.appendChild(head);
        if (collapsed) return;
        rows.forEach((it) => list.appendChild(queueCard(it)));
      });
    }

    if (note) {
      if (state.queue.error && queueScriptOld()) {
        note.textContent = state.queue.items.length ? '⚠️ 마지막으로 받은 목록입니다 — 시트 스크립트를 새 버전으로 배포하면 최신으로 바뀝니다.' : '';
      } else if (state.queue.error) {
        if (state.queue.items.length) {
          note.textContent = '⚠️ 시트에서 새로 불러오지 못해 마지막으로 받은 목록을 보여 줍니다.' +
            (state.queue.cachedAt ? ' (' + fmtDay(state.queue.cachedAt) + ')' : '');
        } else {
          note.textContent = '⚠️ 청구 대기 목록을 불러오지 못했습니다: ' + state.queue.error;
        }
      } else {
        note.textContent = '틱틱 #보험금 → 15분마다 자동 등록 · 목록의 이름·사유는 시트에만 저장됩니다' +
          (state.queue.loadedAt ? ' · ' + new Date(state.queue.loadedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ' 기준' : '');
      }
    }
    renderQueueClaimBar();
  }

  function queueCard(it) {
    const card = document.createElement('div');
    const days = (it.state === 'filed' || it.state === 'reviewing') ? queueDays(it.filedAt || it.created) : null;
    const warn = days != null && days >= 7;
    card.className = 'q-card ' + (QUEUE_CLASS[it.state] || 's-ready') + (days != null && days >= 14 ? ' urgent' : '');
    card.dataset.qid = it.id;
    const title = [it.name, it.reason].filter(Boolean).join(' · ') || '(이름 없음)';
    let when = '';
    if (it.state === 'ready' && it.due) {
      when = '예정 ' + fmtDay(it.due).slice(5);
    } else if (it.state !== 'paid' && it.filedAt) {
      when = '접수 ' + fmtDay(it.filedAt).slice(5) + (days != null ? ' · D+' + days : '');
    } else if (it.state === 'paid' && it.paidAt) {
      when = '지급 ' + fmtDay(it.paidAt).slice(5);
    }
    const badges = it.insurers.map((n) => '<span class="q-badge">' + esc(n) + '</span>').join('') +
      '<span class="' + (QUEUE_FLAGS[it.state] || 'q-badge') + '">' + QUEUE_LABEL[it.state] + '</span>' +
      (it.state === 'ready' && it.due ? '' : '') +
      (warn ? '<span class="q-badge ' + (days >= 14 ? 'hot' : 'warn') + '">' + (days >= 14 ? 'D+' + days + ' · 확인 필요' : '확인 필요') + '</span>' : '') +
      (it._local ? '<span class="q-badge warn">이 기기에만</span>' : '');

    const actions = [];
    if (it.state === 'ready') {
      actions.push('<button type="button" class="btn btn-primary btn-sm" data-qact="start">청구 시작</button>');
      actions.push('<button type="button" class="btn btn-ghost btn-sm" data-qact="next">청구 완료로</button>');
    }
    if (it.state === 'filed' || it.state === 'reviewing') {
      actions.push('<button type="button" class="btn btn-primary btn-sm" data-qact="next">' + QUEUE_LABEL[QUEUE_NEXT[it.state]] + queueRo(QUEUE_LABEL[QUEUE_NEXT[it.state]]) + '</button>');
    }
    if (it.state === 'paid') {
      actions.push('<button type="button" class="btn btn-ghost btn-sm" data-qact="prev">진행 중으로 되돌리기</button>');
    } else if (it.state !== 'ready') {
      actions.push('<button type="button" class="btn btn-ghost btn-sm" data-qact="prev">' + QUEUE_LABEL[QUEUE_PREV[it.state]] + queueRo(QUEUE_LABEL[QUEUE_PREV[it.state]]) + ' 되돌리기</button>');
    }
    if (it.state !== 'ready' && it.state !== 'paid') {
      actions.push('<button type="button" class="btn btn-ghost btn-sm" data-qact="hist">📋 청구이력</button>');
    }
    // 어느 단계에서든 내용·보험사·메모를 고치고 지울 수 있다 (v1.16.0)
    actions.push('<button type="button" class="btn btn-ghost btn-sm" data-qact="edit">✏️ 수정</button>');
    actions.push('<button type="button" class="btn btn-danger btn-sm" data-qact="del">🗑️ 삭제</button>');

    const memoHtml = it.memo
      ? '<p class="q-memo q-memo-hit" data-qact="edit" title="눌러서 메모 고치기">' +
        esc(it.memo.length > 160 ? it.memo.slice(0, 159) + '…' : it.memo) + '</p>'
      : '';

    card.innerHTML =
      '<div class="q-title"><strong>' + esc(title) + '</strong>' + (when ? '<span class="q-when">' + esc(when) + '</span>' : '') + '</div>' +
      '<div class="q-badges">' + badges + '</div>' +
      memoHtml +
      '<div class="q-actions">' + actions.join('') + '</div>';

    card.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-qact]');
      if (!btn) return;
      const act = btn.dataset.qact;
      if (act === 'start') { startClaimFromQueue(it); return; }
      if (act === 'next') { setQueueState(it, QUEUE_NEXT[it.state]); return; }
      if (act === 'prev') { setQueueState(it, QUEUE_PREV[it.state]); return; }
      if (act === 'hist') { openHistory(it.name ? queueLocalCustomerId(it.name) : null); return; }
      if (act === 'edit') { openQueueModal(it); return; }
      if (act === 'del') { deleteQueueItem(it); return; }
    });
    return card;
  }

  function queueLocalCustomerId(name) {
    const key = nameKey(name);
    const hit = state.customers.find((c) => nameKey(c.name) === key);
    return hit ? hit.id : null;
  }

  async function setQueueState(it, next) {
    if (!it || QUEUE_STATES.indexOf(next) < 0 || it.state === next) return;
    const today = todayISO();
    it.state = next;
    if (next === 'filed' && !it.filedAt) it.filedAt = today;
    if (next === 'paid') it.paidAt = today;
    if (next === 'ready' || next === 'reviewing') it.paidAt = '';
    it._local = true;
    queueOverSet(it.id, { state: next, filedAt: it.filedAt || '', paidAt: it.paidAt || '', at: new Date().toISOString() });
    queueCacheWrite(state.queue.items);
    renderQueue();
    try {
      const res = await api.updatePending(it.id, next, it.row);
      if (!res || !res.ok) throw new Error((res && res.error) || '상태 저장 실패');
      it._local = false;
      queueOverSet(it.id, null);
      if (res.filedAt) it.filedAt = dayKey(res.filedAt);
      queueCacheWrite(state.queue.items);
      toast('“' + QUEUE_LABEL[next] + '”으로 바꿨습니다.');
    } catch (e) {
      toast('시트에는 아직 못 적었습니다 — 이 기기에만 저장했어요. (' + (e.message || e) + ')', 4200);
    }
    renderQueue();
  }

  /* 청구 대기 카드 → 1단계(보험사 체크)로 이동하고 이름·사유를 미리 채운다 */
  function startClaimFromQueue(it) {
    if (!it) return;
    state.queueClaim = { id: it.id, name: it.name, reason: it.reason, insurers: it.insurers.slice(), filedMarked: false };
    const ids = insurerIdsFrom(it.insurers.join(','));
    state.selectedIds = ids;
    state.template = selectedTemplates()[0] || null;
    clearResults();
    initConsentForTemplate();
    renderInsurers();
    renderChips();
    renderNotify();
    renderCustomerLine();
    updateNextState();
    applyQueueReason(it.reason);
    go(1);
    renderQueueClaimBar();
    if (ids.length) toast('보험사 ' + ids.length + '곳을 미리 골라 두었습니다. 고객을 확인하고 진행하세요.', 2600);
    else if (it.insurers.length) toast('보험사 이름을 양식과 잇지 못했습니다 — 1단계에서 직접 골라 주세요.', 3600);
    queuePickCustomer(it.name);
  }

  function applyQueueReason(reason) {
    const r = String(reason || '').trim();
    if (!r) return;
    const detail = $('#fDetail');
    if (detail && !detail.value.trim()) detail.value = r;
    // 사유 끝의 치료 형태(통원·입원·수술·진단)를 3단계 칩에도 반영한다
    const m = r.match(/(통원|입원|수술|진단)\s*$/);
    if (m) {
      if ($('#fTreatType')) $('#fTreatType').value = m[1];
      if (!state.claims.treatType) {
        state.claims.treatType = m[1];
        renderChips();
      }
    }
  }

  function renderQueueClaimBar() {
    const bar = $('#queueClaimBar');
    if (!bar) return;
    const q = state.queueClaim;
    bar.classList.toggle('hidden', !q);
    if (!q) return;
    const txt = $('#queueClaimText');
    if (txt) txt.textContent = (q.done ? '✅ 청구 완료로 옮겼습니다: ' : '🗂 청구 중: ') +
      [q.name, q.reason].filter(Boolean).join(' · ') +
      (q.insurers.length ? ' (' + q.insurers.join('·') + ')' : '');
  }

  function clearQueueClaim() {
    state.queueClaim = null;
    renderQueueClaimBar();
    if (state.step === 1) renderQueue();
  }

  async function queuePickCustomer(name) {
    const key = nameKey(name);
    if (!key) return;
    const locals = state.customers.filter((c) => nameKey(c.name) === key);
    if (locals.length === 1) { pickCustomer(locals[0]); return; }
    if (locals.length > 1) { queuePrefillSearch(name); return; }
    if (sheetConnected()) {
      try { if (!state.sheet.loadedAt) await fetchSheetCustomers(); } catch (e) { /* 연결 오류는 조용히 */ }
      const hits = (state.sheet.customers || []).filter((sc) => nameKey(sc.name) === key);
      if (hits.length === 1) { queueAdoptSheetCustomer(hits[0]); return; }
      if (hits.length > 1) { queuePrefillSearch(name); return; }
    }
    queuePrefillSearch(name);
    toast(name + ' 고객이 아직 등록되어 있지 않습니다. 2단계에서 ＋ 새 고객으로 등록해 주세요.', 4200);
  }

  function queuePrefillSearch(name) {
    const el = $('#custSearch');
    if (el) { el.value = name; renderCustomers(); }
  }

  function queueAdoptSheetCustomer(sc) {
    ensureUnlocked(() => {
      hydrateSheetCustomer(sc);
      const local = upsertLocalFromSheet(sc);
      state.selectedId = local.id;
      store.saveCustomers();
      prefillFromCustomer(local, true);
      renderCustomers();
      renderCustomerLine();
      updateNextState();
      toast(local.name + ' 고객을 시트에서 불러와 골랐습니다.', 2600);
    });
  }

  /* 청구이력에 기록된 순간(청구서를 만들어 시트에 저장한 때) 그 대기 건을 '청구 완료'로 올린다 */
  async function queueAfterSheetSave() {
    const q = state.queueClaim;
    if (!q || q.filedMarked) return;
    q.filedMarked = true;
    const item = (state.queue.items || []).find((it) => it.id === q.id);
    if (!item) return;
    if (item.state === 'ready') {
      await setQueueState(item, 'filed');
      q.done = true;
      renderQueueClaimBar();
      toast('청구 대기 → 청구 완료로 옮겼습니다. 팩스 발송 뒤 카드에서 진행 중으로 바꾸세요.', 4200);
    }
  }

  /* ---------------- 초기화 ---------------- */
  async function init() {
    store.loadSettings();
    store.loadCustomers();
    store.loadClaims();
    store.loadHistHidden();
    store.loadContractors();
    seedSamples();
    setLockIcon();
    updateSheetStatus();
    $('#fWriteDate').value = todayISO();
    $('#fAccidentDate').value = todayISO();

    try {
      await loadTemplates();
    } catch (e) {
      toast('양식 정보를 불러오지 못했습니다.');
      console.error(e);
    }
    renderInsurers();
    renderChips();
    renderCustomers();
    renderCustomerLine();
    initOptionsUI();
    if (state.templates.length) initConsentForTemplate();
    pad.init();
    pad2.init();
    go(1);
    if (sheetConnected()) {
      loadQueue(true);        // 청구 대기 목록 첫 호출 (v1.15.0)
      setView('queue');       // v1.17.0 — 첫 화면은 청구 대기
    } else {
      setView('claim');
    }

    // 화면 탭 (v1.17.0)
    $$('#viewTabs [data-vtab]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.vtab)));
    if ($('#queueToClaim')) $('#queueToClaim').addEventListener('click', () => setView('claim'));

    // 이벤트
    $('#btnNext').addEventListener('click', next);
    $('#btnPrev').addEventListener('click', () => go(state.step - 1));
    $$('.step').forEach((s) => s.addEventListener('click', () => {
      const n = Number(s.dataset.step);
      if (n === 1 || selectedTemplates().length) go(n);
      else toast('먼저 보험사를 선택하세요.');
    }));
    $('#btnUnlock').addEventListener('click', () => openUnlock());
    $('#btnLock').addEventListener('click', () => {
      if (isUnlocked()) {
        state.master = null;
        state.customers.forEach((c) => { c._reveal = false; });
        setLockIcon(); renderCustomers(); toast('잠갔습니다.');
      } else openUnlock();
    });
    $('#unlockOk').addEventListener('click', doUnlock);
    $('#unlockCancel').addEventListener('click', () => $('#unlockModal').classList.add('hidden'));
    $('#masterInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') doUnlock(); });

    $('#custSearch').addEventListener('input', renderCustomers);
    $('#btnHistory').addEventListener('click', () => openHistory(null));

    // 청구 대기 · 진행 상황 (v1.15.0)
    if ($('#queueRefresh')) $('#queueRefresh').addEventListener('click', () => {
      state.queue.loadedAt = 0;
      loadQueue(true);
    });
    // 직접 등록·수정·삭제 (v1.16.0)
    if ($('#queueAdd')) $('#queueAdd').addEventListener('click', () => openQueueModal(null));
    if ($('#qSave')) $('#qSave').addEventListener('click', saveQueueItem);
    if ($('#qCancel')) $('#qCancel').addEventListener('click', closeQueueModal);
    if ($('#qModalClose')) $('#qModalClose').addEventListener('click', closeQueueModal);
    if ($('#qDelete')) $('#qDelete').addEventListener('click', () => {
      const it = state.queue.editing;
      if (!it) return;
      closeQueueModal();
      deleteQueueItem(it);
    });
    if ($('#queueModal')) $('#queueModal').addEventListener('click', (ev) => {
      if (ev.target === $('#queueModal')) closeQueueModal();
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      const modal = $('#queueModal');
      if (modal && !modal.classList.contains('hidden')) closeQueueModal();
    });
    const qNameEl = $('#qName');
    if (qNameEl) qNameEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); const r = $('#qReason'); if (r) r.focus(); }
    });
    ['#qReason', '#qInsOther'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveQueueItem(); } });
    });
    if ($('#queueFilter')) $('#queueFilter').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-qf]');
      if (!btn) return;
      state.queue.filter = btn.dataset.qf || '';
      renderQueue();
    });
    if ($('#queueList')) $('#queueList').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-qshow]');
      if (!btn) return;
      state.queue.showPaid = true;
      renderQueue();
    });
    if ($('#queueClaimClear')) $('#queueClaimClear').addEventListener('click', clearQueueClaim);
    $('#histClose').addEventListener('click', closeHistory);
    $('#histSearch').addEventListener('input', (e) => {
      state.hist.q = e.target.value || '';
      renderHistory();
    });
    const histPeriod = $('#histPeriod');
    if (histPeriod) histPeriod.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-period]');
      if (!btn) return;
      state.hist.period = btn.dataset.period === 'month' ? 'month' : 'all';
      renderHistory();
    });
    const histChips = $('#histStatusChips');
    if (histChips) histChips.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-chip]');
      if (!btn) return;
      state.hist.status = btn.dataset.chip || '';
      renderHistory();
    });
    $('#histAllBtn').addEventListener('click', () => {
      state.hist.customerId = null;
      renderHistory();
    });
    $('#histClearLocal').addEventListener('click', clearLocalHistory);
    $('#btnAddCustomer').addEventListener('click', () => {
      if (!isUnlocked()) { openUnlock(() => openCustomerModal(null)); return; }
      openCustomerModal(null);
    });
    $('#custSave').addEventListener('click', saveCustomer);
    $('#custCancel').addEventListener('click', () => $('#customerModal').classList.add('hidden'));
    $('#custDelete').addEventListener('click', deleteCustomer);
    if ($('#btnPickFamily')) $('#btnPickFamily').addEventListener('click', () => openImportModal('family'));

    $('#btnSettings').addEventListener('click', openSettings);
    $('#setCancel').addEventListener('click', () => $('#settingsModal').classList.add('hidden'));
    $('#setSave').addEventListener('click', saveSettings);
    $('#setExport').addEventListener('click', exportCustomers);
    $('#setOpenSheet').addEventListener('click', () => {
      $('#settingsModal').classList.add('hidden');
      openSheetModal();
    });

    // 구글 시트 연동
    $('#btnSheet').addEventListener('click', openSheetModal);
    $('#shClose').addEventListener('click', closeSheetModal);
    $('#shSave').addEventListener('click', saveSheetUrl);
    $('#shTest').addEventListener('click', () => testSheetConnection(false));
    $('#shDisconnect').addEventListener('click', disconnectSheet);
    $('#shLoadCustomers').addEventListener('click', () => loadSheetIntoModal('customers'));
    $('#shLoadHistory').addEventListener('click', () => loadSheetIntoModal('history'));
    if ($('#shMigrate')) $('#shMigrate').addEventListener('click', migrateSheetEncrypt);
    if ($('#shDecrypt')) $('#shDecrypt').addEventListener('click', decryptSheetPlain);
    $('#btnSheetCustomers').addEventListener('click', () => openImportModal('select'));
    $('#custSheet').addEventListener('click', () => openImportModal('fill'));
    $('#impClose').addEventListener('click', closeImportModal);
    $('#impSearch').addEventListener('input', renderImportList);
    $('#impReload').addEventListener('click', () => {
      if (!sheetConnected()) { toast('먼저 ☁️ 연동 설정에서 URL을 저장하세요.'); return; }
      fetchSheetCustomers().then(() => { renderImportList(); toast('시트에서 고객을 다시 불러왔습니다.'); })
        .catch((e) => toast('불러오지 못했습니다: ' + (e.message || e), 3000));
    });
    $('#impOpenSheet').addEventListener('click', () => { closeImportModal(); openSheetModal(); });

    // 📱 모바일 발송 대기 (v1.14.0)
    $('#btnMobile').addEventListener('click', openMobileModal);
    $('#mobClose').addEventListener('click', closeMobileModal);
    $('#mobReload').addEventListener('click', () => { refreshMobileBadge(true).then(() => renderMobileList()); });
    $('#mobileList').addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'connect') { closeMobileModal(); openSheetModal(); return; }
      if (act === 'reload') { refreshMobileBadge(true).then(() => renderMobileList()); return; }
      const item = el.closest('[data-id]');
      const id = item ? item.dataset.id : '';
      if (!id) return;
      if (act === 'toggle') {
        state.mobile.openId = state.mobile.openId === id ? null : id;
        renderMobileList();
      } else if (act === 'fax') {
        const it = state.mobile.items.find((x) => x.id === id);
        if (!it || !it.fax) return;
        copyText(it.fax).then((ok) => toast(ok
          ? (it.insurer || '보험사') + ' : ' + it.fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요'
          : '복사가 안 되면 화면의 번호를 직접 입력하세요', 3800));
      } else if (act === 'share') {
        shareMobileItem(id, el);
      } else if (act === 'del') {
        deleteMobileItemAsk(id, el);
      }
    });

    initDropZone();
    // 발행 시 시트 자동 저장 설정
    $('#chkSheetAuto').addEventListener('change', (e) => {
      state.settings.sheetAuto = e.target.checked;
      store.saveSettings();
      renderSheetSaveBox();
    });
    $('#fTreatType').addEventListener('change', renderSheetSaveBox);
    $('#fSheetMemo').addEventListener('input', () => { if (state.step === 6) renderSheetSaveBox(); });

    $('#btnSignClear').addEventListener('click', () => pad.clear());
    $('#btnSignType').addEventListener('click', () => pad.typeName());
    $('#btnSign2Clear').addEventListener('click', () => pad2.clear());
    $('#btnSign2Type').addEventListener('click', () => pad2.typeName());

    // 계약자·수익자 (v1.8) — 본인 청구 ↔ 분리 입력
    $('#chkContractorSame').addEventListener('change', (e) => {
      state.opts.contractorSame = e.target.checked;
      if (!state.opts.contractorSame) {
        const d = contractorData();
        if (!d.name) { $('#fContractorName').value = ''; }
      }
      renderContractorUI();
    });
    ['#fContractorName', '#fContractorRrn', '#fContractorRelationEtc'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => renderContractorUI());
    });
    $('#fContractorRelation').addEventListener('change', () => {
      const wrap = $('#contractorRelationEtcWrap');
      if (wrap) wrap.classList.toggle('hidden', $('#fContractorRelation').value !== '기타');
      renderContractorUI();
    });
    $('#fContractorRrn').addEventListener('blur', (e) => {
      const d = digitsOnly(e.target.value);
      if (d.length === 13) e.target.value = prettyRrn(d);
    });
    $('#btnPickContractor').addEventListener('click', () => openImportModal('contractor'));
    $('#chkContractorAccount').addEventListener('change', (e) => {
      state.opts.contractorAccount = e.target.checked;
      if (state.opts.contractorAccount) applyContractorAccount();
    });
    const applySug = $('#btnApplySuggest');
    if (applySug) applySug.addEventListener('click', () => applyContractorSuggestion(state.suggest));
    const partyLine = $('#partyLine');
    if (partyLine) partyLine.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-act="edit-party"]')) go(2);
    });

    // 상세 동의서 전체 동의
    $('#chkConsentAll').addEventListener('change', (e) => {
      state.consent.all = e.target.checked;
      syncConsentUI();
    });

    // 보상안내 받으실 분 / 계좌 방식 / 선택 기재 항목
    $$('#chipsRecipient .chip').forEach((b) => b.addEventListener('click', () => toggleRecipient(b.dataset.value)));
    $$('#chipsAccount .chip').forEach((b) => b.addEventListener('click', () => setAccountMode(b.dataset.value)));
    $$('#includeBox input[type=checkbox]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.opts.include[cb.dataset.k] = cb.checked;
        const inp = $('#f' + cb.dataset.k.charAt(0).toUpperCase() + cb.dataset.k.slice(1));
        if (inp) inp.disabled = !cb.checked;
        if (state.step === 6) renderSummary();
      });
    });
    ['#fRecipientName', '#fRecipientPhone', '#fRecipientRelation'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => { if (state.step === 6) renderSummary(); });
    });
    if ($('#btnRecipientAuto')) {
      $('#btnRecipientAuto').addEventListener('click', () => {
        syncRecipientFields('force');
        toast('고른 분의 성명·연락처로 채웠습니다.', 2000);
      });
    }

    $('#fileInput').addEventListener('change', (e) => {
      addFiles(e.target.files);
      e.target.value = '';
    });

    // 필요 서류 체크리스트 — 항목 터치로 상태 전환, 금액·비급여 입력에 따라 기준이 바뀐다
    const docList = $('#docCheckList');
    if (docList) {
      docList.addEventListener('click', (ev) => {
        const row = ev.target.closest('[data-doc]');
        if (!row) return;
        cycleDocState(row.dataset.doc);
      });
    }
    const docAmt = $('#docAmount');
    if (docAmt) {
      docAmt.addEventListener('input', () => {
        state.docCheck.amount = digitsOnly(docAmt.value);
        renderDocCheck();
        if (state.step === 6) renderSummary();
      });
      docAmt.addEventListener('blur', () => {
        const n = docAmount();
        docAmt.value = n ? wonText(n) : '';
        state.docCheck.amount = n ? String(n) : '';
        renderDocCheck();
      });
    }
    const docNb = $('#docNonBenefit');
    if (docNb) {
      docNb.addEventListener('change', () => {
        state.docCheck.nonBenefit = !!docNb.checked;
        renderDocCheck();
        if (state.step === 6) renderSummary();
      });
    }

    $('#btnGenerate').addEventListener('click', generate);
    $('#btnDrive').addEventListener('click', saveCurrentToDrive);
    if ($('#btnMobileSave')) $('#btnMobileSave').addEventListener('click', () => saveMobileAt(0, $('#btnMobileSave')));
    if ($('#btnSheetSave')) $('#btnSheetSave').addEventListener('click', saveCurrentClaim);
    if ($('#btnLockSave')) $('#btnLockSave').addEventListener('click', () => saveLockedAt(0));
    $('#btnShare').addEventListener('click', sharePdf);
    $('#btnFaxCopy').addEventListener('click', copyFax);
    $('#btnPreview').addEventListener('click', () => {
      if (!state.pdfBlob) { toast('먼저 청구서를 만드세요.'); return; }
      const url = (state.results[0] && state.results[0].url) || URL.createObjectURL(state.pdfBlob);
      openPreview(url, state.pdfName);
    });

    // 여러 보험사 발행 결과 — 카드별 다운로드·공유·시트 저장·미리보기·팩스 복사, 전체 저장, 추가 작성
    $('#btnDownload').addEventListener('click', saveAllResults);
    $('#btnAgain').addEventListener('click', againWithOtherInsurer);
    $('#resultCards').addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      const i = Number(btn.dataset.i);
      const r = state.results[i];
      if (!r) return;
      if (btn.dataset.act === 'preview') {
        openPreview(r.url, r.name);
      } else if (btn.dataset.act === 'share') {
        shareResultAt(i);
      } else if (btn.dataset.act === 'sheet') {
        saveResultToSheetAt(i, btn);
      } else if (btn.dataset.act === 'drive') {
        uploadResultToDrive(i, btn);
      } else if (btn.dataset.act === 'mobile') {
        saveMobileAt(i, btn);
      } else if (btn.dataset.act === 'lock') {
        saveLockedAt(i);
      } else if (btn.dataset.act === 'fax') {
        const fax = (r.tpl && r.tpl.fax) || '';
        if (!fax) return;
        copyText(fax).then((ok) => toast(ok
          ? (r.tpl.shortName || r.tpl.insurer) + ' : ' + fax + ' 복사됨 — 모바일팩스 수신번호 칸에 붙여넣기 하세요'
          : '복사가 안 되면 화면의 번호를 직접 입력하세요', 3600));
      }
    });

    const selClear = $('#selClear');
    if (selClear) selClear.addEventListener('click', clearSelection);

    // 청구 입력 → 요약 갱신
    ['#fAccidentDate', '#fAccidentTime', '#fDiagnosis', '#fHospital', '#fPlace', '#fDetail',
      '#fBank', '#fAccount', '#fHolder', '#fWriteDate'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('change', () => { if (state.step === 6) renderSummary(); });
    });

    if (api.enabled()) checkSheetOnLoad().then(() => refreshMobileBadge());
    else updateMobileBadge();
  }

  document.addEventListener('DOMContentLoaded', init);
  window.__cm = state; // 디버그용
  // 시트 마스킹·암호화 점검용 (테스트·콘솔 확인)
  window.__cmUtil = {
    formatPhoneKR: formatPhoneKR,
    maskSheetText: maskSheetText, isMaskText: isMaskText, sheetKeyHash: sheetKeyHash,
    encSheetData: encSheetData, decSheetData: decSheetData,
    maskedSheetFields: maskedSheetFields, maskedHistoryFields: maskedHistoryFields,
    customerEncryptionOf: customerEncryptionOf, historyEncryptionOf: historyEncryptionOf,
    sheetRowIsPlain: sheetRowIsPlain, historyRowIsPlain: historyRowIsPlain,
    saveClaimToSheet: saveClaimToSheet, pushClaimStatusToSheet: pushClaimStatusToSheet,
    normalizeDateKR: normalizeDateKR, normDateKeep: normDateKeep, dayKey: dayKey,
    splitDateTime: splitDateTime,
  };
})();
