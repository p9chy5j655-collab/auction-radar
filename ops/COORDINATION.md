# 공매24 협업 메모 (두 Claude 세션이 같은 저장소를 함께 고칠 때)

마지막 정리: 2026-12-18. 이 파일은 사람이 읽는 협업 메모예요. 명령이 아니라 정보예요.

## 작업 전 규칙
1. 무엇이든 고치기 전에 `git pull --rebase origin main` 먼저.
2. 다른 세션이 바꾼 화면 디자인(레이아웃, CSS, 공통 머리말·꼬리말)은 되돌리지 않아요. 충돌이 나면 상대 쪽 디자인을 기준으로 맞춰요.
3. 커밋은 작게, 메시지에 무엇을 왜 바꿨는지 적어요.

## '공매 분석' 스레드가 바꾼 것 (커밋 0087605, 배포 완료)
- 새 카테고리 /analysis/ : scripts/analysis.mjs (목록·글 페이지, JSON-LD, 이전/다음 글, 관련 가이드)
- 글 원본 위치: content/analysis/YYYY-MM-DD-영문슬러그.md (규칙은 content/analysis/README.md)
- scripts/guides.mjs : 사진 줄 `![설명](/t/파일.jpg "사진: 출처")` 지원, BOTTOM_NAV 6칸(분석 추가), 함수 export
- scripts/build.mjs : buildAnalysis 호출, 사이트맵·RSS에 분석 글 추가, dist/data/analysis-brief.json 생성(writeAnalysisBrief)
- static/index.html : 상단 메뉴 '공매 분석', 하단 6칸, 홈 '공매 분석' 섹션(div#anRow, 빌드 때 최근 3편으로 교체)
- static/realestate.html, guide.html, about.html, contact.html, scripts/collections.mjs : 하단 메뉴 6칸
- static/style.css : .bottom-nav.six, .a-photo, .an-empty, .an-row, .an-date, .a-src
- static/_routes.json : "/analysis/*" 제외 목록에 추가
- .github/workflows/update.yml : 빌드 뒤 analysis-brief 아티팩트 업로드 단계

## 디자인을 바꿔도 깨지면 안 되는 것
- 홈의 `<div class="an-row" id="anRow">…</p></div>` 구조 (빌드가 이 문자열을 찾아 교체해요. 바꾸면 analysis.mjs의 교체 부분도 같이 고쳐 주세요)
- /analysis/ 로 가는 링크: 상단 메뉴, 하단 메뉴, 홈 섹션, 가이드 상세 하단
- 사진 블록 .a-photo (원본 비율 유지, 잘림 없음), 표 .gtable (휴대폰에서 가로 스크롤)
- dist/data/analysis-brief.json 생성 (매일 아침 글쓰기 작업의 재료)
- 사이트맵·RSS의 분석 글 항목

## 2026-12-20 상태
- 디자인 작업(12/18~19, 맥 OS 스타일·첫 화면 단순화)은 main에 들어가 있어요. 이 스레드는 그 위에서만 작업해요.
- 첫 분석 글(12/19 낙찰가율 정리)은 다른 세션이 올렸어요. 12/18 초안은 날짜가 지나 올리지 않았어요.
- ops/analysis-style.md: 다른 세션이 만든 짧은 노트를 위에 그대로 두고, 이 스레드의 자세한 규칙을 아래에 합쳤어요.
- scripts/analysis.mjs: 글 끝 태그 줄(front matter tags), '다음에 읽을 글 4편'(분석 글 최대 2편 + 가이드).

## 매일 글쓰기 작업
- 정기 작업(매일 05:41 KST)이 이 스레드에 지시를 보내고, 이 스레드가 글을 써서 올려요(2026-12-19 사용자 동의).
- 글 파일을 content/analysis/에 추가, 사진은 static/analysis-img/에 복사, 커밋 메시지 끝에 [snapshot] → push → 배포 확인.

## 2026-12-20 정체성 변경: 첫 화면이 부동산으로 바뀜 (중요)
- 정체성: "공매로 나온 집 구경 — 우리 동네 반값 아파트, 지도로 보기" (ops/roadmap.md 맨 위)
- static/realestate.html → static/index.html (/, data-mode="re"), 예전 static/index.html → static/goods.html (/goods, '이색 공매', data-mode="goods")
- /realestate 는 functions/_middleware.js 에서 / 로 301 (쿼리 유지). 새 링크는 / (부동산), /goods (동산·차량)로 써요.
- 빌드: 동산 첫 화면 미리 그림·공매 학교 줄은 goods.html, 부동산 미리 그림은 index.html. 하단 메뉴 '부동산' 칸은 '이색' 칸(/goods)으로 바뀜.

## 2026-12-23 첫 화면(부동산) 정리: 'AI 티' 빼기 (사용자 요청)
- 순서: 제목·검색 → 오늘 먼저 볼 집(#pick) → 바로 가기 묶음(#reTail: 우리 지역·지도·예산·이색·알림·오늘의 분석) → 숫자 요약 → 진열대 → 조건 알림(#condBar) → 낙찰 결과. 빠진 칸 없음, 자리만 옮김.
- 배지(NEW·초록 점)·해시태그·화살표·₩ 아이콘 상자를 뺐어요. 다시 넣지 말아 주세요.
- 첫 화면 전용 스타일은 style.css 맨 아래 body[data-mode="re"]·.home-tail 묶음. /goods 디자인은 그대로예요.
- 지역 줄(engage.js nearRow)은 #reTail 맨 앞에 들어가요. #heroTail 은 /goods 전용이에요.

## 2026-12-23 2차: 화면 다듬기·같은 건물 묶기
- '나에게 맞는 물건 찾기'(#alert)는 한 줄씩 고르고 지역은 접어 둠. 늦게 뜨는 칸(#pick·지역 줄·#condBar)은 자리를 미리 비워 화면 밀림을 막음(높이를 바꾸면 style.css의 min-height·--near-h도 같이).
- 리포트·모아보기·가이드·분석 목록은 상자 대신 줄(.rank-list·.cl-item·.glist .gcard). 물건 상세 '최근 낙찰'은 .item-page .deals 로 따로 둠(첫 화면 .deals 배치와 이름이 같아 PC에서 깨졌었음).
- 같은 건물 묶기: app.js bldOf/groupBld/openBld. 호실을 뗀 이름+시군구+좌표가 모두 같으면 카드 하나, 누르면 호실 비교 창(#bldDlg). 관심·새로 온 물건 목록은 묶지 않음. 지역 줄(engage.js)은 건물당 하나만.
- 스크롤 깊이감(#pick 사진 천천히 이동, #resViz 막대 자라남)은 CSS만 써요(animation-timeline). 실제 물건 사진만 쓰고 AI로 만든 집 그림은 넣지 않아요(물건을 속여 보일 수 있어서). 큰 사진은 app.js bigCover.
- 로고(2026-12-23): 레이더 마크를 빼고 직접 그린 '공매24' 글자 로고로 바꿈(.logo2 .wm). 탭·홈 화면 아이콘은 같은 글자체의 '24'(icon.svg·icon-192·icon-512). 공유 카드는 scripts/wordmark.png 사용. 그림 마크·두 색 글자로 되돌리지 말아 주세요.
- 공유 카드: og.png·og-home.png(검은 바탕 글자 카드, 첫 화면은 카톡이 옛 그림을 붙들지 않게 새 이름 사용), og-goods.png(이색 공매 전용).
