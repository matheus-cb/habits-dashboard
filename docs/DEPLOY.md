# Deploy do dashboard

SPA de Vite: build estático, sem servidor. Vercel, Netlify ou qualquer host de
arquivos serve.

## O rewrite não é opcional

```json
{ "source": "/((?!assets/).*)", "destination": "/index.html" }
```

Sem ele, abrir `/insights` ou `/assistant` **diretamente** dá 404 — o arquivo não
existe no disco, e o roteamento é do React no navegador. Funciona quando você navega
de dentro do app e quebra quando recarrega a página ou compartilha o link, que é o
caso em que alguém abre.

O `(?!assets/)` exclui os arquivos gerados pelo build. Sem a exclusão, um pedido de
`/assets/index-abc.js` receberia o `index.html` e a aplicação não carregaria — e a
falha seria uma tela branca, sem erro de rede que a explique.

## A variável é embutida no BUILD

```
VITE_API_URL=https://sua-api.up.railway.app/api/v1
```

`import.meta.env` do Vite é substituído em tempo de **build**, não lido em tempo de
execução. Trocar a URL exige **rebuild** — configurar no painel depois do deploy não
tem efeito, e o sintoma é o dashboard falando com a API antiga sem nada indicando por
quê.

Inclua o `/api/v1`. O cliente concatena o caminho direto (`${API_BASE}/habits`), sem
inserir prefixo.

## E o CORS do outro lado

A API precisa de `CORS_ORIGIN` com a URL **exata** deste deploy, sem barra final. Se
não bater, o login falha com uma mensagem de CORS no console — que é a mensagem certa
e aponta para a configuração, não para o código.

Já aconteceu em desenvolvimento: o `.env` dizia `localhost:3001` e o dev server subia
em `3010`. A API aceita lista separada por vírgula, então preview e produção podem
coexistir.
