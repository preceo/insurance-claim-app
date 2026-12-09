/*************************************************************
 * 클레임메이트 · 구글 시트 중계 스크립트 (v1.10.0)  — 저장소 공용판
 * 시트: 「클레임메이트 고객·청구 관리」
 *   탭1 고객정보 / 탭2 청구이력
 * -----------------------------------------------------------
 *  · GET  ?action=ping       → 연결 확인
 *  · GET  ?action=customers  → 고객정보 목록
 *  · GET  ?action=history    → 청구이력 최근 목록 (limit)
 *  · POST {action:'saveClaim'}    → 고객정보 추가/갱신 + 청구이력 1행 추가
 *  · POST {action:'saveCustomer'} → 고객정보만 추가/갱신
 *  · POST {action:'encryptAll'}   → 기존 평문 행을 한 번에 암호화 (v1.8.0)
 *  · POST {action:'savePdf'}      → PDF(잠금본)를 드라이브 「보험금 청구」 폴더에 저장 (v1.9.0)
 *  · GET/POST {action:'updateClaimStatus'} → 청구이력 1행의 진행상태·진행메모 수정 (v1.6.0)
 *  · POST {action:'saveMobile'}   → 평문 PDF를 「보험금 청구/_모바일발송대기」에 임시 저장 + 시트 대기 목록 1행 (v1.10.0)
 *  · GET  {action:'mobilePending'} → 모바일 발송 대기 목록 (v1.10.0)
 *  · POST {action:'mobilePdf'}    → 대기 중인 평문 PDF 를 base64 로 읽기 (v1.10.0)
 *  · POST {action:'deleteMobilePending'} → 임시 PDF 휴지통 + 대기 목록 행 삭제 (v1.10.0)
 *  · GET  ?action=pending    → 청구대기 목록 (틱틱 #보험금 대기 건 · 진행 상태) (v1.11.0)
 *  · POST {action:'updatePending'} → 청구대기 1행의 상태(ready/filed/reviewing/paid) 변경 (v1.11.0)
 *  · POST {action:'addPending'}    → 청구대기에 앱에서 직접 1건 등록 (v1.12.0)
 *  · POST {action:'editPending'}   → 청구대기 1건의 이름·사유·보험사·메모·예정일 수정 (v1.12.0)
 *  · POST {action:'deletePending'} → 청구대기 1건 삭제(행 삭제) (v1.12.0)
 *
 *  ★ v1.10.0 모바일 발송 대기 (PC 에서 만들고 폰에서 팩스) ★
 *    PC 6단계에서 「📱 모바일 발송용 임시저장」을 누르면 **비밀번호 없는 평문 PDF**를
 *    드라이브 「보험금 청구」 아래 「_모바일발송대기」 폴더에 두고, 시트 「모바일발송대기」 탭에
 *    id·고객명·보험사·팩스번호·사고일·파일명·fileId·생성일시를 적습니다.
 *    핸드폰 앱이 그 PDF를 base64 로 받아 모바일팩스로 넘기고, **공유가 끝나면(또는 사용자가
 *    「발송완료·임시파일 삭제」를 누르면) 파일을 휴지통으로 보내고 행을 지웁니다.**
 *    → 「보험금 청구」 폴더에는 기존 552300 잠금본만 남습니다.
 *    · 같은 파일명으로 다시 임시저장하면 이전 임시 파일을 지우고 그 행을 갱신합니다(중복 없음).
 *    · 이 대기 폴더의 PDF 는 **평문**입니다. 폰으로 넘긴 뒤 바로 지우도록 앱이 안내합니다.
 *
 *  ★ v1.9.0 드라이브 보관함 ★
 *    앱이 만든 잠금 PDF(열기 비밀번호 552300, 브라우저에서 암호화)를 base64 로 받아
 *    내 드라이브 바로 아래의 「보험금 청구」 폴더에 'YYYYMMDD_피보험자_보험사.pdf' 로 저장합니다.
 *    · 폴더가 없으면 루트에 새로 만듭니다. 고객 폴더 안에 있는 이름이 같은 폴더는 쓰지 않습니다.
 *    · 같은 이름 파일이 있으면 그 파일을 휴지통으로 보내고 새 내용으로 다시 만듭니다(재저장).
 *    · 업로드는 락(LockService) 밖에서 처리해 시트 저장이 밀리지 않습니다.
 *    · 처음 이 코드로 재배포할 때 Drive 권한 승인 창이 한 번 더 뜽니다.
 *
 *  ★ v1.8.0 개인정보 보호 ★
 *    주민등록번호·전화번호·주소·계좌번호·직업·메모·병원명·진단명은
 *    앱이 마스킹한 표시값만 각 열에 쓰고, 원문은 '암호화데이터' 열에
 *    AES-256 암호문으로만 보관합니다. 이 스크립트는 암호문을 저장·전달만 하고
 *    복호화하지 않습니다 (복호화 키는 앱의 마스터 비밀번호, 기기에만 있음).
 *    '식별해시' 열은 같은 고객 행을 다시 찾기 위한 HMAC-SHA256 앞 32자로,
 *    원래 값으로 되돌릴 수 없습니다.
 *
 *  설치 (팀원 공통 · 약 2분)
 *   1) 구글 드라이브에서 새 스프레드시트를 만들고 이름을
 *      '클레임메이트 고객·청구 관리'로 저장합니다.
 *   2) 시트 메뉴 [확장 프로그램] → [Apps Script] 를 엽니다.
 *   3) 이 파일 전체를 붙여넣고 저장합니다.
 *      * SHEET_ID 는 비워 두면 '이 시트'(스프레드시트에 붙은 스크립트)를 씁니다.
 *      * 독립 스크립트(script.google.com)에서 쓰려면 SHEET_ID 에 시트 ID를 넣습니다.
 *   4) [배포] → [새 배포] → 유형 '웹 앱'
 *      - 다음 사용자로 실행: "나"
 *      - 액세스 권한: "모든 사용자"
 *   5) 나온 웹앱 URL(.../exec)을 앱 상단 ☁️ '구글 시트 연동'에 붙여넣고 저장 → 연결 테스트
 *   * 처음 배포할 때 Google 권한 승인 창이 뜨면 [고급] → [안전하지 않은 앱으로 이동] → [허용]
 *   * 코드를 고치면 [배포 관리] → 연필 → 버전 '새 버전' → 배포
 *   * 이 URL을 아는 사람은 시트에 쓸 수 있으니 남에게 공유하지 마세요.
 *************************************************************/

var SHEET_ID = '';   // 비워 두면 이 스프레드시트에 붙은 스크립트로 동작
var T_CUSTOMERS = '고객정보';
var T_HISTORY = '청구이력';
var T_PENDING = '청구대기';                  // 틱틱 #보험금 → 청구 대기·진행 추적 (v1.11.0) · 앱 직접 등록 (v1.12.0)
var VERSION = '1.12.0';

var DRIVE_FOLDER = '보험금 청구';            // PDF 보관함 폴더 이름 (v1.9.0)
var MOBILE_FOLDER = '_모바일발송대기';       // 그 아래 임시 평문 PDF 폴더 (v1.10.0)
var T_MOBILE = '모바일발송대기';             // 시트 탭 이름 (v1.10.0)
var DRIVE_FOLDER_PROP = 'CLAIM_PDF_FOLDER_ID';
var MAX_PDF_BASE64 = 32 * 1024 * 1024;      // base64 글자 수 상한 (문서 한도 50MB 에 여유를 둔 값)

var ENC_COL = '암호화데이터';
var HASH_COL = '식별해시';

var HEADERS = {
  '고객정보': ['이름', '주민등록번호', '전화번호', '주소', '직업', '은행명', '계좌번호', '메모', '등록일', '수정일', '가족대표',
               HASH_COL, ENC_COL],
  '청구이력': ['접수일자', '이름', '주민등록번호', '보험사', '치료구분', '사고일', '병원명', '진단명', '메모', '등록시각',
               '진행상태', '진행메모', ENC_COL],
  // v1.10.0 — PC 에서 임시저장한 모바일 발송 대기 (평문 PDF 한 건당 1행)
  '모바일발송대기': ['id', '고객명', '보험사', '팩스번호', '사고일', '파일명', 'fileId', '생성일시'],
  // v1.11.0 — 틱틱 #보험금으로 들어온 청구 대기·진행 건 (상태: ready/filed/reviewing/paid)
  '청구대기': ['id', '이름', '사유', '보험사', '메모', '예정일', '상태', '등록일', '출처', '접수일', '지급일', '갱신일']
};
// 글자로 보관해야 하는 열 (앞자리 0 보존)
var TEXT_COLS = {
  '고객정보': [2, 3, 7],   // 주민등록번호, 전화번호, 계좌번호
  '청구이력': [3],         // 주민등록번호
  '청구대기': [6, 8, 10, 11, 12]   // 예정일, 등록일, 접수일, 지급일, 갱신일 (날짜 글자 그대로)
};

/* ---------------- 공통 ---------------- */
function ss_() {
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : null;
  if (!ss) ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('시트를 찾을 수 없습니다. SHEET_ID를 확인하세요.');
  return ss;
}

function json_(obj, callback) {
  var body = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + body + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body)
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function getSheet_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    styleHeader_(sh, HEADERS[name].length);
    applyTextCols_(sh, name);
    return sh;
  }
  // 헤더가 비어 있으면 채운다 (기존 데이터는 건드리지 않음)
  var first = sh.getRange(1, 1, 1, HEADERS[name].length).getValues()[0];
  var empty = first.every(function (v) { return String(v).trim() === ''; });
  if (empty) {
    sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
    styleHeader_(sh, HEADERS[name].length);
  }
  ensureHeaderCols_(sh, name); // 뒤에 늘어난 열(진행상태·진행메모·식별해시·암호화데이터)은 기존 시트에도 붙인다
  applyTextCols_(sh, name);   // 주민번호·전화·계좌 열은 항상 '텍스트' 서식
  return sh;
}

/* 이미 만들어 둔 시트에 새 열 머리글만 덧붙인다 (기존 데이터는 그대로) */
function ensureHeaderCols_(sh, name) {
  var headers = HEADERS[name] || [];
  if (!headers.length) return;
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var row = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v).trim(); });
  var added = false;
  headers.forEach(function (h) {
    if (row.indexOf(h) < 0) {
      // 마지막 빈 칸을 찾아 그 자리에 넣는다 (빈 열이 남아 있어도 어긋나지 않게)
      var at = row.length;
      for (var i = 0; i < row.length; i++) { if (row[i] === '') { at = i; break; } }
      if (at === row.length) row.push(h); else row[at] = h;
      sh.getRange(1, at + 1, 1, 1).setValue(h);
      added = true;
    }
  });
  if (added) styleHeader_(sh, Math.max(sh.getLastColumn(), headers.length));
}

function styleHeader_(sh, cols) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, cols)
    .setFontWeight('bold').setBackground('#0f2540').setFontColor('#ffffff')
    .setVerticalAlignment('middle');
}

function applyTextCols_(sh, name) {
  (TEXT_COLS[name] || []).forEach(function (col) {
    sh.getRange(2, col, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  });
}

function headerMap_(sh, headers) {
  var lastCol = Math.max(sh.getLastColumn(), headers.length);
  var row = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v).trim(); });
  var map = {};
  headers.forEach(function (h) { map[h] = row.indexOf(h); });
  return map;
}

function readRows_(sh, headers) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var width = Math.max(sh.getLastColumn(), headers.length);
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var map = headerMap_(sh, headers);
  return values.map(function (r, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h) {
      var j = map[h];
      o[h] = j >= 0 ? r[j] : '';
    });
    return o;
  }).filter(function (o) {
    return headers.some(function (h) { return String(o[h]).trim() !== ''; });
  });
}

/* 머리글 순서에 맞춰 한 행을 덧붙인다 (열 순서가 바뀌어도 어긋나지 않게) */
function appendRowByHeaders_(sh, name, values) {
  var H = HEADERS[name];
  var map = headerMap_(sh, H);
  var width = Math.max(sh.getLastColumn(), H.length);
  var row = [];
  for (var i = 0; i < width; i++) row.push('');
  H.forEach(function (h) {
    var col = map[h];
    if (col >= 0 && col < width && values[h] !== undefined) row[col] = values[h];
  });
  sh.appendRow(row);
  var newRow = sh.getLastRow();
  (TEXT_COLS[name] || []).forEach(function (col) {
    sh.getRange(newRow, col, 1, 1).setNumberFormat('@');
  });
  return newRow;
}

/* ---------------- 값 정리 ---------------- */
function digits_(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }
function str_(v) { return String(v == null ? '' : v).trim(); }

function fmtRrn_(v) {
  var d = digits_(v);
  if (d.length === 13) return d.slice(0, 6) + '-' + d.slice(6);
  return str_(v);
}

function fmtPhone_(v) {
  var d = digits_(v);
  if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return str_(v);
}

function fmtDate_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd');
  }
  var s = str_(v);
  if (!s) return '';
  // 2026-12-07 · 2026.12.07 · 2026. 12. 7 · 2026/12/7
  var m = s.match(/^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?$/);
  if (m) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);
  // 2026-12-07T09:00:00Z · 2026-12-07 09:00:00+09:00
  if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(s)) {
    var d0 = new Date(s);
    if (!isNaN(d0.getTime())) return Utilities.formatDate(d0, 'Asia/Seoul', 'yyyy-MM-dd');
  }
  var d = digits_(s);
  if (d.length === 8) return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
  // 'Wed Dec 02 2026 09:00:00 GMT+0900 (한국 표준시)' — 요일·시각·표준시를 떼고 날짜만
  var MON = MONTHS_EN;
  m = s.match(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MON[m[1].toLowerCase()]) return m[3] + '-' + pad2_(MON[m[1].toLowerCase()]) + '-' + pad2_(m[2]);
  m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})/);
  if (m && MON[m[2].toLowerCase()]) return m[3] + '-' + pad2_(MON[m[2].toLowerCase()]) + '-' + pad2_(m[1]);
  return s.replace(/[./]/g, '-');
}

var MONTHS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function pad2_(n) { var x = String(Number(n)); return x.length < 2 ? '0' + x : x; }

/* 등록시각·수정일 같은 날짜+시각 칸도 Date 객체면 글자로 (v1.8.1) */
function fmtStamp_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return Utilities.formatDate(v, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
  }
  return str_(v);
}

function nowDates_() {
  var now = new Date();
  return {
    day: Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd'),
    stamp: Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss')
  };
}

function joinList_(v) {
  if (Array.isArray(v)) return v.filter(function (x) { return str_(x); }).join(', ');
  return str_(v);
}

/* 같은 값인지 — 마스킹 값·평문 값이 섞여 있어도 같은 사람을 찾도록 */
function sameRrn_(a, b) {
  var da = digits_(a), db = digits_(b);
  if (da.length === 13 && db.length === 13) return da === db;
  return str_(a) !== '' && str_(a) === str_(b);
}
function samePhone_(a, b) {
  var da = digits_(a), db = digits_(b);
  if (da.length >= 10 && db.length >= 10) return da === db;
  return str_(a) !== '' && str_(a) === str_(b);
}

/* ---------------- 고객정보 ---------------- */
function listCustomers_() {
  var sh = getSheet_(T_CUSTOMERS);
  return readRows_(sh, HEADERS[T_CUSTOMERS]).map(function (o) {
    return {
      name: str_(o['이름']),
      rrn: digits_(o['주민등록번호']),
      rrnText: str_(o['주민등록번호']),
      phone: str_(o['전화번호']),
      address: str_(o['주소']),
      job: str_(o['직업']),
      bank: str_(o['은행명']),
      account: str_(o['계좌번호']),
      familyHead: str_(o['가족대표']),
      memo: str_(o['메모']),
      hash: str_(o[HASH_COL]),
      enc: str_(o[ENC_COL]),
      row: o._row,
      createdAt: fmtDate_(o['등록일']),
      updatedAt: fmtStamp_(o['수정일'])
    };
  }).filter(function (c) { return c.name; });
}

/* 이름 + (식별해시 → 주민등록번호 → 전화번호) 순으로 기존 고객 행을 찾는다 */
function findCustomerRow_(sh, rows, c, name) {
  var hash = str_(c.hash);
  var i;
  if (hash) {
    for (i = 0; i < rows.length; i++) {
      if (str_(rows[i]['이름']) !== name) continue;
      if (str_(rows[i][HASH_COL]) === hash) return rows[i];
    }
  }
  var rowHint = Number(c.row) || 0;
  if (rowHint >= 2) {
    for (i = 0; i < rows.length; i++) {
      if (rows[i]._row === rowHint && str_(rows[i]['이름']) === name) return rows[i];
    }
  }
  if (str_(c.rrn)) {
    for (i = 0; i < rows.length; i++) {
      if (str_(rows[i]['이름']) !== name) continue;
      if (sameRrn_(rows[i]['주민등록번호'], c.rrn)) return rows[i];
    }
  }
  if (str_(c.phone)) {
    for (i = 0; i < rows.length; i++) {
      if (str_(rows[i]['이름']) !== name) continue;
      if (samePhone_(rows[i]['전화번호'], c.phone)) return rows[i];
    }
  }
  // 아직 암호화하지 않은 예전 평문 행 — 이름이 같고 암호화데이터·식별해시가 비어 있으면 그 행을 이어받는다
  for (i = 0; i < rows.length; i++) {
    if (str_(rows[i]['이름']) !== name) continue;
    if (str_(rows[i][ENC_COL]) === '' && str_(rows[i][HASH_COL]) === '') return rows[i];
  }
  return null;
}

function customerRow_(c, dates) {
  var o = {
    '이름': str_(c.name),
    '주민등록번호': str_(c.rrn),
    '전화번호': str_(c.phone),
    '주소': str_(c.address),
    '직업': str_(c.job),
    '은행명': str_(c.bank),
    '계좌번호': str_(c.account),
    '메모': str_(c.memo),
    '수정일': dates.stamp
  };
  o[HASH_COL] = str_(c.hash);
  o[ENC_COL] = str_(c.enc);
  return o;
}

/**
 * 이름 + 식별해시/주민등록번호/전화번호 로 기존 고객을 찾고, 없으면 새 행을 추가한다.
 * enc(암호문)가 있으면 마스킹 값 그대로(빈 값도 포함) 덮어쓰고,
 * 없으면 예전 방식대로 평문을 정리해 비어 있지 않은 값만 갱신한다.
 */
function upsertCustomer_(c, dates) {
  var sh = getSheet_(T_CUSTOMERS);
  var H = HEADERS[T_CUSTOMERS];
  var map = headerMap_(sh, H);
  var rows = readRows_(sh, H);
  var name = str_(c.name);
  var secure = str_(c.enc) !== '';

  if (!secure) {
    // 예전 앱이 보낸 평문 — 표시 형식만 맞춘다
    c.rrn = digits_(c.rrn) ? fmtRrn_(c.rrn) : str_(c.rrn);
    c.phone = fmtPhone_(c.phone);
  }

  var found = findCustomerRow_(sh, rows, c, name);

  if (found) {
    var vals = customerRow_(c, dates);
    delete vals['이름'];
    delete vals['등록일'];
    Object.keys(vals).forEach(function (k) {
      var col = map[k];
      if (col < 0) return;
      var v = vals[k];
      if (!secure && (v === '' || v == null)) return;      // 빈 값은 기존 유지 (예전 방식)
      var cell = sh.getRange(found._row, col + 1).setValue(v);
      if ((TEXT_COLS[T_CUSTOMERS] || []).indexOf(col + 1) >= 0) cell.setNumberFormat('@');
    });
    if (c.familyHead !== undefined && c.familyHead !== null) {
      var famCol = map['가족대표'];
      if (famCol >= 0) sh.getRange(found._row, famCol + 1).setValue(str_(c.familyHead));
    }
    return { status: 'updated', row: found._row, name: name,
             rrn: str_(c.rrn) || str_(found['주민등록번호']) };
  }

  var rowVals = customerRow_(c, dates);
  rowVals['이름'] = name;
  rowVals['등록일'] = dates.day;
  rowVals['가족대표'] = str_(c.familyHead);
  var newRow = appendRowByHeaders_(sh, T_CUSTOMERS, rowVals);
  return { status: 'created', row: newRow, name: name, rrn: str_(c.rrn) };
}

/* ---------------- 청구이력 ---------------- */
function addHistory_(c, b, dates, customerRrn) {
  var sh = getSheet_(T_HISTORY);
  var secure = str_(b.enc) !== '';
  var rrnText = secure
    ? str_(c.rrn)
    : (digits_(c.rrn) ? fmtRrn_(c.rrn) : str_(customerRrn || ''));
  var vals = {
    '접수일자': dates.day,
    '이름': str_(c.name),
    '주민등록번호': rrnText,
    '보험사': joinList_(b.insurers != null ? b.insurers : b.insurer),
    '치료구분': str_(b.treatType),
    '사고일': fmtDate_(b.accidentDate),
    '병원명': str_(b.hospital),
    '진단명': str_(b.diagnosis),
    '메모': str_(b.memo),
    '등록시각': dates.stamp,
    '진행상태': str_(b.status) || '접수완료',
    '진행메모': str_(b.statusMemo)
  };
  vals[ENC_COL] = str_(b.enc || c.enc);   // saveClaim 은 암호문을 c.enc 로도 넘긴다
  var newRow = appendRowByHeaders_(sh, T_HISTORY, vals);
  return { row: newRow };
}

function listHistory_(limit) {
  var sh = getSheet_(T_HISTORY);
  var rows = readRows_(sh, HEADERS[T_HISTORY]).map(function (o) {
    return {
      date: fmtDate_(o['접수일자']),
      name: str_(o['이름']),
      rrn: str_(o['주민등록번호']),
      insurer: str_(o['보험사']),
      treatType: str_(o['치료구분']),
      accidentDate: fmtDate_(o['사고일']),
      hospital: str_(o['병원명']),
      diagnosis: str_(o['진단명']),
      memo: str_(o['메모']),
      savedAt: fmtStamp_(o['등록시각']),
      status: str_(o['진행상태']),
      statusMemo: str_(o['진행메모']),
      enc: str_(o[ENC_COL]),
      row: o._row
    };
  });
  rows.reverse();                       // 최신이 위로
  var n = Number(limit) || 100;
  return rows.slice(0, n);
}

/* ---------------- 기존 평문 일괄 암호화 (v1.8.0) ----------------
   앱이 마스킹 값·암호문·식별해시를 만들어 보내면, 머리글에 있는 열만 골라
   한 번에 덮어쓴다. 암호화는 앱(브라우저)에서 하고 이 스크립트는 저장만 한다. */
function encryptAll_(b) {
  var counts = {
    customers: writeEncRows_(T_CUSTOMERS, b && b.customers),
    history: writeEncRows_(T_HISTORY, b && b.history)
  };
  return { ok: true, app: 'claimmate-sheet', version: VERSION, counts: counts };
}

function writeEncRows_(name, list) {
  if (!list || !list.length) return 0;
  var sh = getSheet_(name);
  var H = HEADERS[name];
  var map = headerMap_(sh, H);
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var width = Math.max(sh.getLastColumn(), H.length);
  var data = sh.getRange(2, 1, last - 1, width).getValues();
  var n = 0;
  list.forEach(function (it) {
    var idx = (Number(it && it.row) || 0) - 2;
    if (idx < 0 || idx >= data.length) return;
    var vals = (it && it.values) || {};
    Object.keys(vals).forEach(function (k) {
      var col = map[k];
      if (col < 0) return;                      // 머리글에 없는 열은 무시
      data[idx][col] = str_(vals[k]);
    });
    if (str_(it.enc)) {
      var ec = map[ENC_COL];
      if (ec >= 0) data[idx][ec] = str_(it.enc);
    }
    if (name === T_CUSTOMERS && str_(it.hash)) {
      var hc = map[HASH_COL];
      if (hc >= 0) data[idx][hc] = str_(it.hash);
    }
    n++;
  });
  if (!n) return 0;
  sh.getRange(2, 1, data.length, width).setValues(data);
  applyTextCols_(sh, name);
  return n;
}

/* ---------------- 드라이브 보관함 (v1.9.0) ----------------
   앱이 만든 잠금 PDF 를 「보험금 청구」 폴더에 저장한다.
   · 내 드라이브 바로 아래(루트)의 같은 이름 폴더만 쓴다 — 고객별 폴더 안에 있는
     이름이 같은 폴더(예: '전성희(231019)-우화정/보험금 청구')를 잘못 고르지 않도록.
   · 없으면 루트에 새로 만든다. 폴더 ID 는 스크립트 속성에 기억해 다음부터 바로 찾는다. */
function claimPdfFolder_(name) {
  var folderName = str_(name) || DRIVE_FOLDER;
  var props = PropertiesService.getScriptProperties();
  var cached = props.getProperty(DRIVE_FOLDER_PROP);
  if (cached) {
    try {
      var f = DriveApp.getFolderById(cached);
      if (f && !f.isTrashed() && f.getName() === folderName) return f;
    } catch (x) { /* 지워졌으면 아래에서 다시 찾는다 */ }
  }
  var rootId = DriveApp.getRootFolder().getId();
  var it = DriveApp.getFoldersByName(folderName);
  while (it.hasNext()) {
    var cand = it.next();
    if (cand.isTrashed()) continue;
    var atRoot = false;
    var parents = cand.getParents();
    while (parents.hasNext()) {
      if (parents.next().getId() === rootId) { atRoot = true; break; }
    }
    if (atRoot) {
      props.setProperty(DRIVE_FOLDER_PROP, cand.getId());
      return cand;
    }
  }
  var made = DriveApp.createFolder(folderName);
  props.setProperty(DRIVE_FOLDER_PROP, made.getId());
  return made;
}

/* 파일 이름에 쓸 수 없는 글자를 지운다 — 앱이 이미 정리해 보내지만 한 번 더 막는다 */
function safeFileName_(v) {
  var s = str_(v).replace(/[\\\/:*?"<>|\r\n\t]+/g, '').replace(/\s+/g, ' ').trim();
  if (s.length > 120) s = s.slice(0, 120);
  return s;
}

/* POST {action:'savePdf', name, base64, mimeType, folder, overwrite}
   → 드라이브 「보험금 청구」 폴더에 저장하고 파일 ID·열기 링크를 돌려준다. */
function savePdf_(b) {
  var name = safeFileName_(b && b.name);
  if (!name) return { ok: false, error: '파일 이름이 없습니다.' };
  if (name.slice(-4).toLowerCase() !== '.pdf') name += '.pdf';
  var b64 = String((b && b.base64) || '').replace(/^data:[^,]*,/, '');
  if (!b64) return { ok: false, error: 'PDF 데이터가 없습니다.' };
  if (b64.length > MAX_PDF_BASE64) {
    return { ok: false, error: 'PDF가 너무 큽니다(' + Math.round(b64.length * 0.75 / 1048576) + 'MB) — 24MB 이하로 나눠 주세요.' };
  }
  var bytes;
  try {
    bytes = Utilities.base64Decode(b64);
  } catch (x) {
    return { ok: false, error: 'PDF 데이터를 읽지 못했습니다: ' + x };
  }
  if (!bytes || !bytes.length) return { ok: false, error: 'PDF 데이터가 비어 있습니다.' };
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') {
    return { ok: false, error: 'PDF 파일이 아닙니다.' };
  }

  var folder = claimPdfFolder_(b && b.folder);
  var blob = Utilities.newBlob(bytes, (b && b.mimeType) || 'application/pdf', name);

  /* 같은 이름 파일이 있으면 휴지통으로 보내고 새 내용으로 다시 만든다.
     (DriveApp 의 setContent·replace 는 글자만 지원해 바이너리 PDF 를 깨뜨린다) */
  var replaced = false;
  var olds = [];
  var it0 = folder.getFilesByName(name);
  while (it0.hasNext()) olds.push(it0.next());
  if (olds.length && b && b.overwrite === false) {
    return { ok: false, error: '같은 이름의 파일이 이미 있습니다.' };
  }
  olds.forEach(function (f0) {
    try { f0.setTrashed(true); replaced = true; } catch (x) { /* 지울 수 없으면 그냥 새로 만든다 */ }
  });

  var file = folder.createFile(blob);
  return {
    ok: true, app: 'claimmate-sheet', version: VERSION,
    fileId: file.getId(), url: file.getUrl(), name: file.getName(),
    folder: folder.getName(), folderId: folder.getId(),
    size: bytes.length, replaced: replaced, at: nowDates_().stamp
  };
}

/* ---------------- 모바일 발송 대기 (v1.10.0) -------------
   PC 에서 만든 **평문** PDF 를 「보험금 청구/_모바일발송대기」에 잠시 두고,
   핸드폰 앱이 base64 로 받아 모바일팩스로 넘긴 뒤 바로 지운다.
   · 목록은 시트 「모바일발송대기」 탭의 메타데이터로만 관리한다.
   · 폴더를 찾지 못하면 「보험금 청구」 아래에 새로 만든다. */
function mobileFolder_() {
  var base = claimPdfFolder_(DRIVE_FOLDER);
  var it = base.getFoldersByName(MOBILE_FOLDER);
  while (it.hasNext()) {
    var f = it.next();
    if (!f.isTrashed()) return f;
  }
  return base.createFolder(MOBILE_FOLDER);
}

function mobileItems_() {
  var sh = getSheet_(T_MOBILE);
  return readRows_(sh, HEADERS[T_MOBILE]).map(function (o) {
    return {
      row: o._row,
      id: str_(o['id']),
      customer: str_(o['고객명']),
      insurer: str_(o['보험사']),
      fax: str_(o['팩스번호']),
      accidentDate: fmtDate_(o['사고일']),
      name: str_(o['파일명']),
      fileId: str_(o['fileId']),
      createdAt: fmtStamp_(o['생성일시'])
    };
  }).filter(function (i) { return i.id && i.name; });
}

function listMobile_() {
  var items = mobileItems_();
  items.reverse();                       // 최근에 임시저장한 것이 위로
  return { ok: true, app: 'claimmate-sheet', version: VERSION,
           count: items.length, items: items, at: nowDates_().stamp };
}

/* POST {action:'saveMobile', name, base64, customer, insurer, fax, accidentDate}
   → 평문 PDF 를 임시 폴더에 저장하고 대기 목록에 1행 적는다. 같은 파일명이면 갱신. */
function saveMobile_(b) {
  var name = safeFileName_(b && b.name);
  if (!name) return { ok: false, error: '파일 이름이 없습니다.' };
  if (name.slice(-4).toLowerCase() !== '.pdf') name += '.pdf';
  var b64 = String((b && b.base64) || '').replace(/^data:[^,]*,/, '');
  if (!b64) return { ok: false, error: 'PDF 데이터가 없습니다.' };
  if (b64.length > MAX_PDF_BASE64) {
    return { ok: false, error: 'PDF가 너무 큽니다(' + Math.round(b64.length * 0.75 / 1048576) + 'MB) — 24MB 이하로 나눠 주세요.' };
  }
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (x) {
    return { ok: false, error: 'PDF 데이터를 읽지 못했습니다: ' + x };
  }
  if (!bytes || !bytes.length) return { ok: false, error: 'PDF 데이터가 비어 있습니다.' };
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') {
    return { ok: false, error: 'PDF 파일이 아닙니다.' };
  }

  var folder = mobileFolder_();
  /* 같은 이름이 있으면 휴지통으로 보내고 새로 만든다 (DriveApp.setContent 는 글자만 지원) */
  var olds = [];
  var it0 = folder.getFilesByName(name);
  while (it0.hasNext()) olds.push(it0.next());
  olds.forEach(function (f0) {
    try { f0.setTrashed(true); } catch (x) { /* 지울 수 없으면 그냥 새로 만든다 */ }
  });
  var file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', name));
  var fileId = file.getId();

  var dates = nowDates_();
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var sh = getSheet_(T_MOBILE);
    var H = HEADERS[T_MOBILE];
    var map = headerMap_(sh, H);
    var rows = readRows_(sh, H);
    var same = null;
    for (var i = 0; i < rows.length; i++) {
      if (str_(rows[i]['파일명']) === name) { same = rows[i]; break; }
    }
    var id = same ? (str_(same['id']) || Utilities.getUuid()) : Utilities.getUuid();
    var vals = {
      'id': id, '고객명': str_(b.customer), '보험사': str_(b.insurer),
      '팩스번호': str_(b.fax), '사고일': fmtDate_(b.accidentDate),
      '파일명': name, 'fileId': fileId, '생성일시': dates.stamp
    };
    var row = 0;
    if (same) {
      Object.keys(vals).forEach(function (k) {
        var col = map[k];
        if (col >= 0) sh.getRange(same._row, col + 1).setValue(vals[k]);
      });
      row = same._row;
    } else {
      row = appendRowByHeaders_(sh, T_MOBILE, vals);
    }
    return {
      ok: true, app: 'claimmate-sheet', version: VERSION, replaced: !!same, row: row,
      folder: DRIVE_FOLDER + '/' + MOBILE_FOLDER,
      item: { id: id, customer: vals['고객명'], insurer: vals['보험사'], fax: vals['팩스번호'],
              accidentDate: vals['사고일'], name: name, fileId: fileId, createdAt: dates.stamp },
      size: bytes.length
    };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* POST {action:'mobilePdf', id} — 대기 중인 평문 PDF 를 base64 로 돌려준다 */
function mobilePdf_(b) {
  var id = str_(b && b.id);
  var fileId0 = str_(b && b.fileId);
  if (!id && !fileId0) return { ok: false, error: 'id 가 없습니다.' };
  var items = mobileItems_();
  var hit = null;
  for (var i = 0; i < items.length; i++) {
    if ((id && items[i].id === id) || (!id && fileId0 && items[i].fileId === fileId0)) { hit = items[i]; break; }
  }
  if (!hit) return { ok: false, error: '대기 목록에서 찾지 못했습니다. 새로고침 해 보세요.' };
  var fid = hit.fileId || fileId0;
  if (!fid) return { ok: false, error: '파일 ID가 없습니다.' };
  var file;
  try {
    file = DriveApp.getFileById(fid);
  } catch (x) {
    return { ok: false, error: '드라이브에서 임시 PDF를 찾지 못했습니다(이미 지웠을 수 있습니다).' };
  }
  if (file.isTrashed()) return { ok: false, error: '임시 PDF가 이미 휴지통에 있습니다.' };
  var bytes = file.getBlob().getBytes();
  if (!bytes || !bytes.length) return { ok: false, error: '임시 PDF가 비어 있습니다.' };
  if (bytes.length > MAX_PDF_BASE64 * 0.75) {
    return { ok: false, error: 'PDF가 너무 큽니다(' + Math.round(bytes.length / 1048576) + 'MB) — PC 에서 다시 임시저장 해 주세요.' };
  }
  return {
    ok: true, app: 'claimmate-sheet', version: VERSION, id: hit.id, name: hit.name,
    insurer: hit.insurer, fax: hit.fax, mimeType: 'application/pdf', size: bytes.length,
    base64: Utilities.base64Encode(bytes)
  };
}

/* POST {action:'deleteMobilePending', id} — 임시 PDF 를 휴지통으로 보내고 대기 목록 행을 지운다 */
function deleteMobile_(b) {
  var id = str_(b && b.id);
  var fileId0 = str_(b && b.fileId);
  var name0 = str_(b && b.name);
  if (!id && !fileId0 && !name0) return { ok: false, error: 'id 가 없습니다.' };
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var sh = getSheet_(T_MOBILE);
    var H = HEADERS[T_MOBILE];
    var rows = readRows_(sh, H);
    var hit = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if ((id && str_(r['id']) === id) || (!id && fileId0 && str_(r['fileId']) === fileId0) ||
          (!id && !fileId0 && name0 && str_(r['파일명']) === name0)) { hit = r; break; }
    }
    if (!hit) return { ok: true, deleted: false, error: '대기 목록에 없습니다.' };
    var fid = str_(hit['fileId']) || fileId0;
    var trashed = false;
    if (fid) {
      try { DriveApp.getFileById(fid).setTrashed(true); trashed = true; } catch (x) { /* 이미 지운 파일 */ }
    }
    sh.deleteRow(hit._row);
    return { ok: true, app: 'claimmate-sheet', version: VERSION, deleted: true, trashed: trashed,
             id: str_(hit['id']), name: str_(hit['파일명']) };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------------- 청구대기 (v1.11.0) ----------------
   틱틱 #보험금 으로 들어온 청구 대기·진행 건을 읽고 상태만 바꾼다.
   상태값은 앱과 시트가 그대로 나눠 쓰는 영문 4단계:
     ready(시작 전) · filed(청구 완료) · reviewing(진행 중) · paid(지급 완료)
   고객 이름·사유는 시트에만 있고 공개 저장소에는 남기지 않는다. */
var PENDING_STATES = ['ready', 'filed', 'reviewing', 'paid'];

function listPending_() {
  var sh = getSheet_(T_PENDING);
  var rows = readRows_(sh, HEADERS[T_PENDING]).map(function (o) {
    return {
      row: o._row,
      id: str_(o['id']),
      name: str_(o['이름']),
      reason: str_(o['사유']),
      insurers: str_(o['보험사']),
      memo: str_(o['메모']),
      due: fmtDate_(o['예정일']),
      state: str_(o['상태']) || 'ready',
      created: fmtDate_(o['등록일']),
      source: str_(o['출처']),
      filedAt: fmtDate_(o['접수일']),
      paidAt: fmtDate_(o['지급일']),
      updatedAt: fmtStamp_(o['갱신일'])
    };
  }).filter(function (p) { return p.name || p.reason; });
  // 상태 글자가 비었거나 낯설면 '시작 전'으로 본다
  rows.forEach(function (p) {
    if (PENDING_STATES.indexOf(p.state) < 0) p.state = 'ready';
  });
  return rows;
}

function updatePending_(b) {
  var id = str_(b && b.id);
  var state = str_(b && b.state);
  var rowHint = Number((b && b.row) || 0);
  if (PENDING_STATES.indexOf(state) < 0) {
    return { ok: false, error: '알 수 없는 상태: ' + state };
  }
  var sh = getSheet_(T_PENDING);
  var headers = HEADERS[T_PENDING];
  var map = headerMap_(sh, headers);
  if (map['상태'] < 0) return { ok: false, error: '청구대기 탭에 상태 열이 없습니다.' };
  var rows = readRows_(sh, headers);
  var hit = null;
  for (var i = 0; i < rows.length; i++) {
    if (id && str_(rows[i]['id']) === id) { hit = rows[i]; break; }
  }
  if (!hit && rowHint > 1) {
    for (var j = 0; j < rows.length; j++) {
      if (Number(rows[j]._row) === rowHint) { hit = rows[j]; break; }
    }
  }
  if (!hit) return { ok: false, error: '청구대기에서 그 건을 찾지 못했습니다: ' + (id || rowHint) };

  var today = nowDates_().day;
  sh.getRange(hit._row, map['상태'] + 1).setValue(state);
  // 접수일은 처음 filed 가 된 날을 남기고, 뒤에 상태를 오가도 지우지 않는다
  if (state === 'filed' && map['접수일'] >= 0 && !fmtDate_(hit['접수일'])) {
    sh.getRange(hit._row, map['접수일'] + 1).setValue(today);
  }
  if (state === 'paid' && map['지급일'] >= 0) {
    sh.getRange(hit._row, map['지급일'] + 1).setValue(today);
  }
  if (state !== 'paid' && state !== 'filed' && map['지급일'] >= 0) {
    // 지급 완료에서 되돌리면 지급일을 비운다
    if (state === 'reviewing' || state === 'ready') sh.getRange(hit._row, map['지급일'] + 1).setValue('');
  }
  if (map['갱신일'] >= 0) sh.getRange(hit._row, map['갱신일'] + 1).setValue(nowDates_().stamp);
  return {
    ok: true, app: 'claimmate-sheet', version: VERSION,
    id: str_(hit['id']), row: hit._row, state: state,
    filedAt: fmtDate_(hit['접수일']) || (state === 'filed' ? today : '')
  };
}

/* ---------------- 청구대기 직접 등록·수정·삭제 (v1.12.0) ----------------
   앱 첫 화면 「청구 대기 · 진행 상황」에서 대기 건을 직접 넣고·고치고·지운다.
   틱틱 자동 등록(sync.py)이 넣은 행도 같은 규칙으로 다루고, 이 스크립트는 손대지 않는다.
     · addPending    : 새 행 1개(상태는 기본 ready, 출처 기본 '앱 직접 등록')
     · editPending   : id 로 찾아 이름·사유·보험사·메모·예정일만 갈아 끼우고 갱신일을 남긴다
     · deletePending : 그 행을 지운다 (행 번호만 알 때는 이름이 같아야 지운다 — 행이 밀려
                       다른 사람의 청구를 지우는 사고를 막는다) */
function pendingRow_(sh, id, rowHint, name) {
  var headers = HEADERS[T_PENDING];
  var rows = readRows_(sh, headers);
  var hit = null;
  if (id) {
    for (var i = 0; i < rows.length; i++) {
      if (str_(rows[i]['id']) === id) { hit = rows[i]; break; }
    }
  }
  if (!hit && rowHint > 1) {
    for (var j = 0; j < rows.length; j++) {
      if (Number(rows[j]._row) !== rowHint) continue;
      if (name && str_(rows[j]['이름']) !== name) {
        return { error: '행 번호가 맞지 않습니다 — 앱에서 새로고침한 뒤 다시 시도해 주세요.' };
      }
      hit = rows[j]; break;
    }
  }
  return { hit: hit, map: headerMap_(sh, headers) };
}

function pendingItemFromRow_(o) {
  return {
    row: o._row, id: str_(o['id']), name: str_(o['이름']), reason: str_(o['사유']),
    insurers: str_(o['보험사']), memo: str_(o['메모']), due: fmtDate_(o['예정일']),
    state: str_(o['상태']) || 'ready', created: fmtDate_(o['등록일']),
    source: str_(o['출처']), filedAt: fmtDate_(o['접수일']), paidAt: fmtDate_(o['지급일']),
    updatedAt: fmtStamp_(o['갱신일'])
  };
}

function addPending_(b) {
  var it = (b && b.item) || b || {};
  var name = str_(it.name);
  if (!name) return { ok: false, error: '고객명이 없습니다.' };
  var id = str_(it.id);
  if (!id) {
    id = 'app_' + new Date().getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }
  var sh = getSheet_(T_PENDING);
  // 같은 id 가 이미 있으면 두 번 넣지 않는다 (전송이 겹쳬도 중복이 생기지 않게)
  var found = pendingRow_(sh, id, 0, '');
  if (found.hit) {
    return { ok: true, version: VERSION, duplicate: true, id: id, row: found.hit._row,
             item: pendingItemFromRow_(found.hit) };
  }
  var dates = nowDates_();
  var state0 = PENDING_STATES.indexOf(str_(it.state)) >= 0 ? str_(it.state) : 'ready';
  var values = {
    'id': id,
    '이름': name,
    '사유': str_(it.reason),
    '보험사': joinList_(it.insurers),
    '메모': str_(it.memo),
    '예정일': fmtDate_(it.due),
    '상태': state0,
    '등록일': fmtDate_(it.created) || dates.day,
    '출처': str_(it.source) || '앱 직접 등록',
    '접수일': '',
    '지급일': '',
    '갱신일': dates.stamp
  };
  var row = appendRowByHeaders_(sh, T_PENDING, values);
  var after = pendingRow_(sh, id, row, '');
  return {
    ok: true, version: VERSION, id: id, row: row,
    item: after.hit ? pendingItemFromRow_(after.hit) : {
      row: row, id: id, name: name, reason: str_(it.reason),
      insurers: joinList_(it.insurers), memo: str_(it.memo), due: fmtDate_(it.due),
      state: state0, created: values['등록일'], source: values['출처'], filedAt: '', paidAt: ''
    }
  };
}

function editPending_(b) {
  var id = str_(b && b.id);
  var rowHint = Number((b && b.row) || 0);
  var sh = getSheet_(T_PENDING);
  var found = pendingRow_(sh, id, rowHint, str_(b && b.name));
  if (found.error) return { ok: false, error: found.error };
  var hit = found.hit;
  if (!hit) return { ok: false, error: '청구대기에서 그 건을 찾지 못했습니다: ' + (id || rowHint) };
  var map = found.map;
  var cols = { '이름': 'name', '사유': 'reason', '보험사': 'insurers', '메모': 'memo', '예정일': 'due' };
  Object.keys(cols).forEach(function (col) {
    var key = cols[col];
    if (map[col] < 0 || b[key] === undefined || b[key] === null) return;
    var v = b[key];
    if (col === '예정일') v = fmtDate_(v);
    else if (col === '보험사') v = joinList_(v);
    else v = str_(v);
    sh.getRange(hit._row, map[col] + 1, 1, 1).setValue(v);
  });
  if (map['갱신일'] >= 0) sh.getRange(hit._row, map['갱신일'] + 1, 1, 1).setValue(nowDates_().stamp);
  var after = pendingRow_(sh, id, hit._row, '');
  return {
    ok: true, version: VERSION, id: str_(id || hit['id']), row: hit._row,
    item: after.hit ? pendingItemFromRow_(after.hit) : null
  };
}

function deletePending_(b) {
  var id = str_(b && b.id);
  var rowHint = Number((b && b.row) || 0);
  var sh = getSheet_(T_PENDING);
  var found = pendingRow_(sh, id, rowHint, str_(b && b.name));
  if (found.error) return { ok: false, error: found.error };
  var hit = found.hit;
  if (!hit) {
    // 이미 없는 건이면 실패가 아니다 — 앱은 목록에서 지우면 된다
    return { ok: true, version: VERSION, deleted: false, id: id, gone: true };
  }
  var label = pendingItemFromRow_(hit);
  sh.deleteRow(hit._row);
  return {
    ok: true, version: VERSION, deleted: true, id: str_(id || label.id), row: hit._row,
    name: label.name, reason: label.reason
  };
}

/* ---------------- 웹앱 ---------------- */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || 'ping';
  var callback = p.callback || null;
  try {
    if (action === 'ping') {
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     time: nowDates_().stamp, sheet: ss_().getName() }, callback);
    }
    if (action === 'customers') {
      var customers = listCustomers_();
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     count: customers.length, customers: customers }, callback);
    }
    if (action === 'history') {
      var history = listHistory_(p.limit);
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     count: history.length, history: history }, callback);
    }
    if (action === 'mobilePending') {
      return json_(listMobile_(), callback);
    }
    if (action === 'pending') {
      var pending = listPending_();
      return json_({ ok: true, app: 'claimmate-sheet', version: VERSION,
                     count: pending.length, pending: pending }, callback);
    }
    if (action === 'saveClaim') {
      // POST가 막히는 환경(사내망·구형 브라우저)을 위한 GET 저장 경로 (JSONP)
      var lockG = LockService.getScriptLock();
      try {
        lockG.waitLock(20000);
        var bodyG = {
          action: 'saveClaim', name: p.name, rrn: p.rrn, phone: p.phone,
          address: p.address, job: p.job, bank: p.bank, account: p.account,
          familyHead: p.familyHead, row: p.row,
          memo: p.memo, insurers: p.insurers, treatType: p.treatType,
          accidentDate: p.accidentDate, hospital: p.hospital, diagnosis: p.diagnosis,
          status: p.status, statusMemo: p.statusMemo,
          enc: p.encPayload, hash: p.keyHash
        };
        return json_(saveClaim_(bodyG), callback);
      } finally {
        try { lockG.releaseLock(); } catch (x) {}
      }
    }
    if (action === 'updateClaimStatus') {
      // 진행상태·진행메모 변경 (v1.6.0) — 웹·미니앱 모두 GET(JSONP) 경로로 부른다
      var lockS = LockService.getScriptLock();
      try {
        lockS.waitLock(20000);
        return json_(updateClaimStatus_(p), callback);
      } finally {
        try { lockS.releaseLock(); } catch (x) {}
      }
    }
    return json_({ ok: false, error: '알 수 없는 요청: ' + action }, callback);
  } catch (err) {
    return json_({ ok: false, error: String(err) }, callback);
  }
}

function doPost(e) {
  // 본문을 락 밖에서 먼저 읽는다 — 드라이브 업로드(v1.9.0)는 시트 락과 상관없이 처리해야
  //   수 MB 전송이 끝날 때까지 다른 저장이 기다리지 않는다.
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { body = {}; }
  var action0 = body.action || '';

  if (action0 === 'savePdf') {
    try {
      return json_(savePdf_(body));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }

  /* v1.10.0 — 모바일 발송 대기. 파일 업로드/읽기/삭제는 무거워서 시트 락 밖에서 처리하고,
     안에서 필요한 시트 행 작업만 함수가 직접 짧게 락을 잡는다. */
  if (action0 === 'saveMobile') {
    try {
      return json_(saveMobile_(body));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }
  if (action0 === 'mobilePdf') {
    try {
      return json_(mobilePdf_(body));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }
  if (action0 === 'deleteMobilePending') {
    try {
      return json_(deleteMobile_(body));
    } catch (err) {
      return json_({ ok: false, error: String(err) });
    }
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var action = body.action || '';

    if (action === 'saveClaim') return json_(saveClaim_(body));
    if (action === 'updateClaimStatus') return json_(updateClaimStatus_(body));
    if (action === 'saveCustomer') {
      var dates0 = nowDates_();
      var c0 = { name: body.name, rrn: body.rrn, phone: body.phone, address: body.address,
                 job: body.job, bank: body.bank, account: body.account, memo: body.memo,
                 familyHead: body.familyHead, enc: body.encPayload, hash: body.keyHash,
                 row: body.row };
      if (!str_(c0.name)) return json_({ ok: false, error: '이름이 없습니다.' });
      var r0 = upsertCustomer_(c0, dates0);
      return json_({ ok: true, customer: r0, version: VERSION });
    }
    if (action === 'updatePending') return json_(updatePending_(body));
    if (action === 'addPending') return json_(addPending_(body));
    if (action === 'editPending') return json_(editPending_(body));
    if (action === 'deletePending') return json_(deletePending_(body));
    if (action === 'encryptAll') return json_(encryptAll_(body));
    return json_({ ok: false, error: '알 수 없는 요청: ' + action });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function saveClaim_(b) {
  var name = str_(b.name);
  if (!name) return { ok: false, error: '고객 이름이 없습니다.' };

  var dates = nowDates_();
  var c = {
    name: name,
    rrn: b.rrn || '',
    phone: b.phone || '',
    address: b.address || '',
    job: b.job || '',
    bank: b.bank || '',
    account: b.account || '',
    memo: b.memo || '',
    familyHead: b.familyHead,
    enc: b.enc || b.encPayload || '',
    hash: b.hash || b.keyHash || '',
    row: b.row || 0
  };
  var customer = upsertCustomer_(c, dates);
  var history = addHistory_(c, b, dates, customer.rrn);
  return {
    ok: true, app: 'claimmate-sheet', version: VERSION,
    customer: customer, history: history, at: dates.stamp
  };
}

/* ---------------- 진행상태 · 진행메모 (v1.6.0) ---------------- */
var CLAIM_STATUSES = ['접수완료', '심사중', '서류보완', '지급완료'];

/* 청구이력 1행의 진행상태·진행메모를 바꾼다.
   행 번호를 알면 그 행, 모르면 등록시각 → 이름·보험사·접수일자 순으로 찾는다. */
function updateClaimStatus_(b) {
  var status = str_(b.status);
  if (CLAIM_STATUSES.indexOf(status) < 0) {
    return { ok: false, error: '진행상태 값이 올바르지 않습니다: ' + status };
  }
  var memo = str_(b.memo);
  var sh = getSheet_(T_HISTORY);
  var H = HEADERS[T_HISTORY];
  var map = headerMap_(sh, H);
  if (map['진행상태'] < 0 || map['진행메모'] < 0) {
    return { ok: false, error: '청구이력 탭에 진행상태·진행메모 열이 없습니다.' };
  }
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, updated: false, row: 0 };

  var width = Math.max(sh.getLastColumn(), H.length);
  var rows = sh.getRange(2, 1, last - 1, width).getValues();
  var ix = {
    name: map['이름'], ins: map['보험사'], day: map['접수일자'],
    stamp: map['등록시각'], st: map['진행상태']
  };
  function cell(r, i) { return (i >= 0 && i < r.length) ? str_(r[i]) : ''; }

  var wantRow = Number(b.row) || 0;
  var wantStamp = str_(b.stamp || '');
  var name = str_(b.name);
  var insurer = str_(b.insurer);
  var day = str_(b.day).replace(/[.\/]/g, '-');
  var target = 0;

  if (wantRow >= 2 && wantRow <= last) target = wantRow;
  if (!target && wantStamp) {
    for (var i = rows.length - 1; i >= 0; i--) {
      if (cell(rows[i], ix.stamp) !== wantStamp) continue;
      if (name && cell(rows[i], ix.name) !== name) continue;
      target = i + 2; break;
    }
  }
  if (!target && name) {
    // 예전 기록(행 번호·등록시각 모름): 같은 날 같은 보험사 행 중 상태가 비어 있는 마지막 행
    for (var j = rows.length - 1; j >= 0; j--) {
      var r = rows[j];
      if (cell(r, ix.name) !== name) continue;
      if (insurer && cell(r, ix.ins).indexOf(insurer) < 0) continue;
      var d = cell(r, ix.day).replace(/[.\/]/g, '-');
      if (day && d && d !== day) continue;
      if (cell(r, ix.st)) continue;
      target = j + 2; break;
    }
  }
  if (!target) return { ok: true, updated: false, row: 0, error: '해당 청구이력 행을 찾지 못했습니다.' };

  sh.getRange(target, map['진행상태'] + 1, 1, 1).setValue(status);
  sh.getRange(target, map['진행메모'] + 1, 1, 1).setValue(memo);
  return { ok: true, updated: true, row: target, status: status, memo: memo };
}

/* ---------------- 시트 꾸미기 (한 번만 실행) ---------------- */
function setup() {
  var c = getSheet_(T_CUSTOMERS);
  var h = getSheet_(T_HISTORY);
  var m = getSheet_(T_MOBILE);   // v1.10.0 — 모바일 발송 대기
  var q = getSheet_(T_PENDING);  // v1.12.0 — 청구 대기 · 진행 상황 (앱 직접 등록 포함)
  styleHeader_(c, HEADERS[T_CUSTOMERS].length);
  styleHeader_(h, HEADERS[T_HISTORY].length);
  styleHeader_(m, HEADERS[T_MOBILE].length);
  styleHeader_(q, HEADERS[T_PENDING].length);
  q.setColumnWidth(1, 130);
  q.setColumnWidth(2, 110);
  q.setColumnWidth(3, 240);
  q.setColumnWidth(4, 160);
  q.setColumnWidth(5, 260);
  m.setColumnWidth(6, 260);
  m.setColumnWidth(8, 160);
  c.setColumnWidths(1, 10, 120);
  c.setColumnWidth(2, 140);
  c.setColumnWidth(4, 300);
  h.setColumnWidths(1, 10, 120);
  h.setColumnWidth(4, 160);
  h.setColumnWidth(7, 200);
  h.setColumnWidth(11, 110);
  h.setColumnWidth(12, 240);
  // 암호문·해시 열은 눈에 띄지 않게 숨긴다 (값은 그대로 보관)
  try {
    var mc = headerMap_(c, HEADERS[T_CUSTOMERS]);
    [colOf_(mc, HASH_COL), colOf_(mc, ENC_COL)].forEach(function (col) {
      if (col >= 0) c.hideColumns(col + 1);
    });
    var mh = headerMap_(h, HEADERS[T_HISTORY]);
    var he = colOf_(mh, ENC_COL);
    if (he >= 0) h.hideColumns(he + 1);
  } catch (x) { /* 숨기기는 실패해도 그만 */ }
  ss_().toast('클레임메이트 시트 준비 완료');
}

function colOf_(map, key) {
  return (map && map[key] !== undefined) ? map[key] : -1;
}
