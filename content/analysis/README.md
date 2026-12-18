# 공매 분석 글 넣는 법 (/analysis/)

매일 아침 정기 작업과 사람 모두 이 규칙을 따라요. 글쓰기 방식은 먼저 `ops/analysis-style.md`를 읽으세요.

## 1. 파일 위치와 이름

- 위치: `content/analysis/`
- 이름: `YYYY-MM-DD-영문-주제.md` (소문자·숫자·하이픈만). 예: `2026-12-19-seoul-apartment-gongmae.md`
- 파일 이름(확장자 뺀 것)이 그대로 주소가 돼요: `https://gongmae24.com/analysis/2026-12-19-seoul-apartment-gongmae`
- 한 번 올린 파일 이름은 바꾸지 마세요(주소가 바뀌어 검색 노출이 끊겨요). 고칠 땐 내용만 고치고 `updated:`를 적어요.

## 2. 머리말(front matter)

```
---
title: 숫자·검색어를 앞에 둔 제목 (60자 안팎)
description: 검색 결과에 보일 설명, 검색어 포함 80자 안팎
topic: 주간 정리            # 주목 물건 / 시세 비교 / 유찰 물건 / 낙찰 결과 / 주간 정리 중 하나
summary1: 3줄 요약 첫째
summary2: 3줄 요약 둘째
summary3: 3줄 요약 셋째
guides: [find-gongmae-items, max-bid-formula]   # 글 끝에 붙일 가이드 slug (content/guides 안에 있는 것만)
source: 온비드 OpenAPI(2026-12-18 15시 기준), 국토교통부 실거래가
updated: 2026-12-19         # 고쳤을 때만
draft: true                 # 아직 올리지 않을 글만 (올릴 땐 줄을 지워요)
---
```

`title`이 없거나 `draft: true`면 사이트에 안 올라가요.

## 3. 본문에 쓸 수 있는 것

- `## 소제목`, `### 작은 소제목` (`# 제목`은 쓰지 않아요. 위 title이 제목이에요)
- 문단, `- 목록`, `1. 번호 목록`, `> 강조 상자`, `**굵게**`
- 표: `| 물건 | 최저가 | 마감 |` + `|---|---|---|` (휴대폰에서 보기 쉽게 4칸 이하)
- 사이트 안 링크: `[물건 이름](/item/물건번호)`, `[가이드](/guides/slug)`
- 사진 한 줄: `![대체 글(검색어 포함)](/t/사진파일.jpg "사진 설명·출처")`
  - 사이트 사진(`/t/...`)이나 https 주소만 돼요. 줄에 사진만 두세요.
- 코드 블록(``` 세 개)은 안 돼요.

## 4. 글 재료(숫자)는 어디서

배포 때마다 사이트가 `data/analysis-brief.json`을 만들어요. 숫자·날짜·사진 주소는 여기서만 가져와요.

- 사이트: `https://gongmae24.com/data/analysis-brief.json`
- GitHub Actions 산출물: 워크플로 "데이터 업데이트 및 배포"의 `analysis-brief` (3일 보관)
  - `gh api "repos/OWNER/REPO/actions/artifacts?name=analysis-brief&per_page=1"` → `archive_download_url`을 받아 압축을 풀어요.
- 들어 있는 것: 지금 올라온 물건 수, 7일 안에 마감하는 부동산, 시세보다 싼 물건, 2회 이상 유찰된 물건, 서울 아파트, 지난 7일 낙찰 결과. 각 물건에 상세 주소(`url`), 사진(`photo`), 감정가·최저가·유찰 횟수·마감 시각(UTC)이 있어요.
- 물건 하나를 더 보려면 `https://gongmae24.com/item/물건번호` 페이지를 확인해요.

## 5. 올리기

1. 파일을 `content/analysis/`에 넣고 커밋, `main`에 푸시해요.
2. 배포가 끝나면(10~20분) 목록 `/analysis/`, 첫 화면 '공매 분석' 칸, 사이트맵, RSS(`/rss.xml`)에 저절로 들어가요.
3. 올라간 주소를 열어 사진·표·링크가 제대로 보이는지 확인해요.
