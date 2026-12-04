#!/bin/zsh
# Liga a IA do OTO: guarda sua chave da Groq como segredo na Netlify (ela não aparece na tela nem vai pro git).
set -e
cd "$(dirname "$0")"
read -s "K?Cole sua chave da Groq (começa com gsk_) e aperte Enter: "; echo
[[ "$K" == gsk_* ]] || { echo "Isso não parece uma chave da Groq."; exit 1; }
npx -y netlify-cli@latest env:set AI_KEY "$K" --secret --context production deploy-preview branch-deploy >/dev/null
echo "Chave salva. Publicando..."
./deploy.sh | tail -2
