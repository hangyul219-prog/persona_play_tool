#!/bin/sh
# Pull the latest sheet and play tool from GitHub, switch them to this server, and deploy.
# Run from this folder after editing the tools on GitHub:  sh deploy.sh
set -e
cd "$(dirname "$0")"
src=.wrangler/src
repos="persona persona_play_tool"
heads() { for r in $repos; do git ls-remote "https://github.com/hangyul219-prog/$r" HEAD | cut -f1; done; }
while :; do
  for r in $repos; do
    if [ -d "$src/$r" ]; then git -C "$src/$r" pull -q; else git clone -q --depth 1 "https://github.com/hangyul219-prog/$r" "$src/$r"; fi
  done
  built=$(for r in $repos; do git -C "$src/$r" rev-parse HEAD; done)
  mkdir -p public/play
  cp "$src/persona/index.html" public/index.html
  cp "$src/persona_play_tool/index.html" public/play/index.html
  # 캐릭터 선택창 오른쪽 아래에 보이는 버전: 플레이 툴 커밋 번호 · 커밋 시각(KST)
  ver=$(TZ=Asia/Seoul git -C "$src/persona_play_tool" log -1 --format='%h · %cd' --date=format-local:'%Y-%m-%d %H:%M')
  sed -i "s|__VP_BUILD__|$ver KST|" public/play/index.html
  rm -rf public/play/assets && cp -r "$src/persona_play_tool/assets" public/play/assets
  python tools/cf_apply.py
  python tools/extract_inline.py
  npx -y wrangler deploy
  # the other repo's run may have finished first with newer code: build again until what is live is what is on GitHub
  [ "$(heads)" = "$built" ] && break
  echo "a repo changed during the deploy: building again"
done
