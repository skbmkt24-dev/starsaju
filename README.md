# 운명의 이상형 — StarSaju

회원가입 없이 양력 생년월일의 삼주를 계산해 한국 연예인 궁합 TOP 3를 보여주는 모바일 중심 Cloudflare Workers 서비스다. 무료 분석은 브라우저에서 결정론적으로 실행되며 원본 생년월일을 서버나 분석 이벤트에 전송하지 않는다.

## 현재 상태

- 앱 버전: `0.1.1`
- 엔진 버전: `starsaju-samju-1.0.0`
- 데이터: 실제 공개 인물 1,000명(남 500·여 500)
- 런타임: Cloudflare Workers + Static Assets
- D1·GA4·광고·운명의 교집합 URL: 선택 설정, 미설정 상태에서도 정상 동작

## 개발

```sh
npm install
npm run check
npm run dev
```

빌드는 `public/`을 검증 후 `dist/`로 복사한다. 배포 대상에는 LAB이나 테스트용 개인정보가 포함되지 않는다.

## D1 연결

실제 데이터베이스 ID는 저장소에 임의로 넣지 않았다.

```sh
npx wrangler login
npx wrangler d1 create starsaju
```

출력된 실제 `database_id`로 `wrangler.jsonc`의 주석 처리된 `d1_databases` 블록을 활성화한 뒤 다음을 실행한다.

```sh
npx wrangler d1 migrations apply starsaju --remote
node scripts/import-d1.mjs
npx wrangler d1 execute starsaju --remote --file .wrangler/tmp/celebrities.sql
```

D1이 연결되지 않으면 Worker 검색 API는 정적 JSON으로 폴백한다. 따라서 공개 전환을 막지 않는다.

## GA4와 광고 연결

`public/config.js`의 빈 값에 승인된 실제 ID만 입력한다.

- `ga4MeasurementId`: GA4 측정 ID
- `adsenseClientId`, `adsenseSlotId`: 일반 광고
- `gamRewardedAdUnitPath`: Google Ad Manager 웹 보상형 광고 단위
- `adMode`: 승인·검증 후에만 `live`
- `mainCtaUrl`: 실제 운명의 교집합 URL이 생긴 뒤에만 입력

개발 모의 광고는 `localhost`에서만 `adMode: "mock"`일 때 동작한다. 광고가 없거나 실패하면 검색 결과를 무료로 연다. 일반 광고 클릭을 유도하지 않는다.

## 데이터 갱신

```sh
npm run data:sync
npm run check:data
```

수집기는 Wikidata SPARQL과 한국어 위키백과 연결을 사용하고 공식 URL이 있는 경우 별도 상태로 기록한다. 출생시간과 허위 인물은 생성하지 않는다. 자세한 기준은 `DATA_REPORT.md`를 참고한다.

### 프로필 사진 갱신

`npm run portraits:sync`는 기존 인물의 Wikidata P18과 Commons 메타데이터를 `data/portrait-audit.json`에 저장한다. 후보 목록에는 파일별 저작자, 출처, 라이선스, 상업적 저작권 이용 판단 및 초상 관련 검토 상태가 남는다. 원본 이미지와 후보 목록은 공개 빌드에 포함되지 않는다.

특정 사진의 상업용 결과 화면 게시 권리가 확인되면 `data/portrait-approvals.json`에 인물 ID, 후보 파일명, Commons SHA-1, 권리 증빙 문서의 참조값, `personalityRights: "confirmed"`, `approvedUses: ["commercial_web"]`, 라이선스와 저작자가 요구하는 표기 문구를 `attribution`에 기록한다. 증빙 문서 자체는 저장소 밖에서 관리한다. 해당 인물의 얼굴과 화질을 확인한 3:4 영역을 원본 픽셀 좌표 `crop: { left, top, width, height }`로 지정하고 `visualReview: "passed"`를 기록한다.

`npm run portraits:prepare`는 해당 원본의 해시를 확인하고 240×320 및 480×640 WebP를 생성한다. 결과물을 시각 확인한 뒤 `data/portrait-assets/`에 커밋한다. 빌드는 승인된 파일만 복사한다. PNG 공유에서 사진을 사용하려면 별도로 `share_card` 권한을 확인해 추가한다. 현재 PNG 사진 합성은 CC BY 4.0 및 CC0에 적용되며 저작자, 원본 출처, 라이선스, 자르기 및 크기 조정을 표시한다.

## 배포

Cloudflare Workers Builds 설정은 프로젝트명을 `starsaju`로 하고 빌드 명령 `npm run build`, 배포 명령 `npx wrangler deploy`를 사용한다. 수동 배포도 동일하다.

```sh
npm run check
npx wrangler deploy
```

실계정 연결과 상용 공개는 승인 후 진행한다. 비밀키는 `.dev.vars` 또는 Cloudflare Secret에만 저장하고 커밋하지 않는다.

## 분석 한계

절기 계산은 한국 표준시와 분 단위 근사를 사용한다. 출생시간이 없으므로 절기 당일은 연주·월주 불확실성을 표시한다. 궁합 점수는 전통 명리 해석을 정량화한 오락용 자체 지표이며 과학적 확률이 아니다.
