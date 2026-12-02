#!/bin/sh
# Verificação única antes de publicar ou integrar: sintaxe, dados, modelos, jornadas e guia offline.
# Uso, na raiz do repositório: sh check.sh
set -e
cd "$(dirname "$0")"
for f in dist/*.js; do node --check "$f"; done
node validate.mjs
for t in test-*.mjs; do node "$t"; done
npm ci --prefix qa --silent
npm test --prefix qa
echo "Verificação completa."
