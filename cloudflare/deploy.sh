#!/bin/sh
# Pull the latest sheet and play tool from GitHub, switch them to this server, and deploy.
# Run from this folder after editing the tools on GitHub:  sh deploy.sh
set -e
cd "$(dirname "$0")"
src=.wrangler/src
for r in persona persona_play_tool; do
  if [ -d "$src/$r" ]; then git -C "$src/$r" pull -q; else git clone -q --depth 1 "https://github.com/hangyul219-prog/$r" "$src/$r"; fi
done
mkdir -p public/play
cp "$src/persona/index.html" public/index.html
cp "$src/persona_play_tool/index.html" public/play/index.html
rm -rf public/play/assets && cp -r "$src/persona_play_tool/assets" public/play/assets
python tools/cf_apply.py
python tools/extract_inline.py
npx -y wrangler deploy
