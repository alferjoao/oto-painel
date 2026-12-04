#!/bin/zsh
# Publica o OTO na Netlify (site + função de login/IA).
set -e
cd "$(dirname "$0")"
rm -rf .deploy && mkdir -p .deploy/site
cp index.html *.js style.css _headers .deploy/site/
[ -d node_modules ] || npm install --silent
npx -y netlify-cli@latest deploy --prod --dir .deploy/site --functions netlify/functions --skip-functions-cache
