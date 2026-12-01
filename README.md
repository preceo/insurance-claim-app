# 클레임메이트 · 보험금 청구서 자동 작성 (1단계 파일럿)

프라임에셋 지사장용 **보험금 청구 웹앱**. 보험사 공식 청구서 PDF에 고객 정보·청구 내용·서명을 넣고,
영수증/진단서(사진·PDF)를 뒤에 합쳐 **하나의 PDF**로 만들어 다운로드·공유·드라이브 저장합니다.

- 서버비 0원: **GitHub Pages(정적) + Google Apps Script + Google Sheets/Drive**
- 모바일 퍼스트 카드형 UI, PC에서도 사용 가능
- 기존 `pickle-ai-office` 저장소와 무관한 독립 저장소

## 바로 쓰기

1. https://preceo.github.io/insurance-claim-app/ 접속
2. 잠금 해제 → 체험용 비밀번호 **1234** (테스트 고객 2명 기본 제공)
3. 보험사 → 고객 → 청구내용 → 서명 → 첨부 → PDF 발행

## 탑재된 공식 양식

| 보험사 | 파일 | 페이지 | 출처 |
|---|---|---|---|
| DB손해보험 | `templates/db_standard.pdf` | 7P (청구서 1p + 동의서 4p + 안내 2p) | DB손해보험 공식 배포 양식 2026-07-29판 (P-0163-1609-0005) |
| 현대해상 | `templates/hyundai_amends01.pdf` | 7P (청구서 1p + 동의서 3p + 예시·안내 3p) | 현대해상 공식 배포 양식 (질병·상해) |

각 양식의 입력 칸 좌표는 `templates/forms.json`에 정의되어 있으며, 새 보험사를 추가할 때는
`templates/forms.json`에 템플릿 항목만 추가하면 됩니다(코드 수정 불필요).

## 보안 · 개인정보

- 주민번호는 브라우저에서 **CryptoJS AES-256**(OpenSSL salted, `U2FsdGVkX1…`)으로 암호화해 저장합니다.
  구글 시트에는 암호문만 남고 평문은 저장되지 않습니다.
- 화면에서는 기본 **마스킹**(`800101-1******`), 마스터 비밀번호로 잠금 해제 후 **👁 전체보기 · 📋 복사**.
- PDF에는 복호화한 **13자리 전체**가 기재됩니다.
- 서버(Apps Script)는 복호화 키를 갖지 않습니다.

## 구성

```
index.html            앱 화면
styles.css            스타일
app.js                앱 로직(암호화·PDF 생성·드라이브 저장)
assets/NanumGothic.ttf 한글 폰트(내장, 오프라인에서도 한글 깨짐 없음)
vendor/               pdf-lib · @pdf-lib/fontkit · crypto-js (CDN 미의존)
templates/            보험사 공식 PDF + forms.json 좌표 정의
apps_script.gs        구글 시트/드라이브 백엔드 (설치 안내 포함)
```

## 구글 시트·드라이브 연결(선택)

1. 새 스프레드시트 → 확장 프로그램 → Apps Script → `apps_script.gs` 전체 붙여넣기
2. 배포 → 새 배포 → 웹 앱 / 실행: 나 / 액세스: 모든 사용자 → URL(`…/exec`) 복사
3. 앱 ⚙️ 설정에 URL 입력 → 저장

연결하면 고객DB·청구내역 시트가 자동 생성되고, 발행한 PDF가 드라이브 `보험금청구_PDF` 폴더에 저장됩니다.

## 한계(1단계)

- 청구서 1페이지에만 자동 기재합니다. 개인정보 동의서(2~5p)의 자필 서명·동의 체크는 직접 하셔야 합니다.
- 모바일 PDF 공유는 `navigator.share` 지원 브라우저(Android Chrome, iOS Safari)에서 동작합니다.
- 보험사 추가 시 좌표 측정이 필요합니다(`forms.json`).

버전 1.0.0 · 2026-12
