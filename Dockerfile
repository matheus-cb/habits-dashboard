# Imagem do dashboard: build do Vite num estágio, nginx servindo o resultado.
#
# ## A variável entra no BUILD, não no runtime
#
# `import.meta.env.VITE_API_URL` é SUBSTITUÍDO por texto quando o Vite compila.
# Não existe como leitura em tempo de execução, então passar a URL no `environment`
# do container não tem efeito nenhum — e o sintoma é o dashboard falando com a API
# errada sem nada indicando por quê. É por isso que ela é `ARG` e não `ENV`.
#
# O default é RELATIVO (`/api/v1`) porque em produção o dashboard e a API
# compartilham origem: a Caddy encaminha `/api/v1/*` para a API e todo o resto
# para cá. Isso faz a imagem deixar de ser específica de um destino — a mesma
# serve qualquer hostname — e elimina CORS por construção, em vez de configurá-lo
# certo. `CORS_ORIGIN` ausente já foi defeito neste ecossistema, pego pelo gate do
# INV-37.
#
# Para um destino de origem diferente (a Vercel, por exemplo, que fala com a API
# noutro domínio), passe a URL absoluta:
#   docker build --build-arg VITE_API_URL=https://api.exemplo.com/api/v1 .
FROM node:22-alpine AS build
WORKDIR /app

# `npm ci` e não `npm install`: valida o lockfile e recusa conflito de peer, que é
# o que o CI faz. `npm install` reconcilia em silêncio, e a divergência entre os
# dois já deixou o CI do mobile vermelho desde a primeira execução.
COPY package*.json ./
RUN npm ci

COPY . .
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
# `npm run build` roda `tsc -b && vite build`: erro de tipo reprova aqui, e não
# vira imagem publicada.
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O - http://127.0.0.1/healthz || exit 1
