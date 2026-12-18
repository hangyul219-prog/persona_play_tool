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
  rm -rf public/play/assets && cp -r "$src/persona_play_tool/assets" public/play/assets
  python tools/cf_apply.py
  python tools/extract_inline.py
  npx -y wrangler deploy
  # the other repo's run may have finished first with newer code: build again until what is live is what is on GitHub
  [ "$(heads)" = "$built" ] && break
  echo "a repo changed during the deploy: building again"
done
