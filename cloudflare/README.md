# 페르소나 벨벳룸

시트(`/`)와 플레이툴(`/play/`)을 Cloudflare Worker 하나로 서비스해요.
주소: https://persona-velvetroom.hangyul052.workers.dev

- `src/worker.js`: 서버. 그룹 코드마다 저장소(Durable Object) 하나에 데이터를 둬요.
- `public/fbshim.js`: 툴이 쓰던 Firebase 대신 이 서버에 붙는 브라우저 쪽 모듈.
- `tools/cf_apply.py`, `tools/extract_inline.py`: 원본 툴을 이 서버용으로 바꾸고, 큰 그림·데이터를 `public/assets/`로 빼요.

툴 원본은 그대로 `persona`(시트)와 `persona_play_tool`(플레이툴)의 `index.html`이에요.
`public/`의 페이지와 그림은 배포할 때 만들어져서 저장소에는 `public/fbshim.js`만 있어요.

## 툴을 고친 뒤

두 저장소 main에 올린 다음, 이 폴더(`persona_play_tool/cloudflare`)에서 실행해요.
처음 한 번은 `npx wrangler login`으로 Cloudflare에 로그인해야 해요.

    sh deploy.sh

`cf_apply.py`가 "not found"로 멈추면 툴의 설정 화면이나 로그인 화면 구조가 바뀐 거예요. 그 부분의 바꾸는 규칙을 고쳐야 해요.

## 그룹 코드

허용된 코드만 쓸 수 있어요. 바꾸거나 더하려면 `npx wrangler secret put GROUPS` (쉼표로 구분).

## 테스트

    npx wrangler dev --port 8790 --persist-to <짧은 경로>
    node tests/shim.test.mjs http://localhost:8790
