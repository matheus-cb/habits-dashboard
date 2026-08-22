#!/usr/bin/env bash
# Validação local. Uma camada só: nada aqui depende de serviço externo — os
# testes dublam `fetch`, então a API não precisa estar de pé.
set -uo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo"

falhou=0
passo() {
  echo ""
  echo "▶ $*"
  if ! "$@"; then
    echo "✗ falhou: $*" >&2
    falhou=1
  fi
}

passo ./scripts/check-agent-docs.sh
# `npm run build` roda tsc junto com o bundle; separar mostra qual dos dois caiu.
passo npx tsc -b --noEmit
passo npm run lint
passo npm test
passo npm run build

echo ""
if [ "$falhou" -ne 0 ]; then
  echo "RESULTADO: falhou." >&2
  exit 1
fi
echo "RESULTADO: tudo passou."
