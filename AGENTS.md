# AGENTS.md

## Objetivo

`habits-dashboard` é o cliente web do ecossistema Habits. Ele não tem regra de
negócio própria: quem calcula aderência, sequência e duplicata é a `habits-api`.
O que este repositório precisa acertar é **o contrato com ela** — o que fazer com
cada status que a API devolve.

Regra nova, invariante ou comando entra **neste arquivo**, que todo agente lê. O
`CLAUDE.md` apenas o importa e guarda o que é mecânica exclusiva do Claude Code;
`scripts/check-agent-docs.sh` verifica isso, como qualquer outra regra daqui.

Não mova regra para `.claude/rules/` nem para `AGENTS.md` de subpasta: o primeiro
o Codex não lê, o segundo o Claude Code não lê.

A numeração `INV-nn` é **compartilhada pelos três repositórios** do ecossistema
(`habits-api`, `habits-dashboard`, `habits-mobile`). INV-21 significa a mesma
coisa nos três. As invariantes de domínio (INV-01 a INV-19) vivem na API; abaixo
estão as que vivem aqui.

## Invariantes

Regras numeradas e testáveis. Use o número no nome do teste e na mensagem de
commit — assim cada regra tem um teste apontável, em vez de "temos testes".

### Próprias — verificadas aqui

Cada uma tem teste em `tests/` que cita o número no nome, e o gate exige isso.

| # | Regra | Onde vive |
|---|---|---|
| **INV-20** | O token vive em **exatamente um** storage por vez: gravar em um remove do outro | `src/lib/api/auth.ts` → `saveToken` |
| **INV-21** | **401** derruba a sessão e leva ao login; **403** e **409** não | `src/lib/api/client.ts` + `src/lib/api/session.ts` |
| **INV-22** | **409** no check-in é duplicata, não erro para o usuário — e a lista é recarregada | `src/hooks/useHabits.ts` → `checkin` |
| **INV-43** | A conversa ativa do assistente fica **acima das rotas** e seu ID vive no `sessionStorage` **por usuário**; “Nova” remove esse ID | `src/contexts/AssistantContext.tsx` + `src/lib/assistant-session.ts` |
| **INV-44** | Escrita aprovada no painel global **invalida a rota montada**; recusa e falha não anunciam mudança | `src/lib/data-refresh.ts` + `src/hooks/useAssistant.ts` |

### Herdadas com faceta local — também verificadas aqui

Regra da API que tem um lado deste cliente, e esse lado **tem teste aqui**. O gate
as exige como as próprias — foi por elas terem ficado de fora que apagar o teste
`INV-11` não era notado por ninguém.

| # | Regra da API | O que se verifica aqui |
|---|---|---|
| **INV-11** | Senha nunca sai do service para a resposta | a senha não vai para storage nenhum |
| **INV-13** | Todo número nasce do cálculo determinístico | a tela lê números do `report`, nunca do texto |
| **INV-15** | `source` declara quem redigiu | o rótulo de origem é renderizado sempre |
| **INV-18** | A IA nunca executa: só o confirm aplica | o confirm manda **só** o token |
| **INV-28** | Escrita do assistente é marcada na origem | o histórico rotula "pelo assistente" |
| **INV-31** | Toda edição grava a versão anterior | o modal de histórico lista e restaura |
| **INV-34** | Escrita do assistente **para** e vira proposta | `ActionCard` só decide; não aplica |
| **INV-15** | Sem chave o app segue íntegro | o chat explica em vez de aceitar e falhar |

### Herdadas da API — contexto, não cobertura

Citadas porque o comportamento daqui depende delas. Os testes estão em
`habits-api`, e o gate deste repositório as exclui de propósito: exigir teste
delas aqui seria duplicar cobertura e mentir sobre onde a garantia mora.

| # | Regra da API | Por que importa aqui |
|---|---|---|
| **INV-01** | Um check-in por hábito por dia, garantido pelo banco | é a origem do **409** que INV-22 trata |
| **INV-19** | A proposta de reagendamento é sugestão, não autorização | quando houver tela de insights, é o que ela precisa respeitar |

Três decisões que sustentam essas regras e não são óbvias no código:

**INV-20 não é "o token fica no localStorage".** Com "lembrar de mim" ele vai
para o `localStorage`, sem, para o `sessionStorage`. A regra real é que os dois
nunca coexistem: `getToken` prefere o `localStorage`, então um token esquecido lá
faria a sessão nova ser ignorada.

**INV-21 avisa antes de lançar.** Vários `catch` do app engolem o erro para
mostrar mensagem na tela. Se o aviso de sessão viesse depois do `throw`, a pessoa
continuaria numa tela autenticada com credencial que o servidor já recusou.
`403` não derruba nada: é "sem acesso a este recurso", não "credencial inválida".

**A tela de insights não aplica nada sozinha.** A proposta de reagendamento é
sugestão, não autorização (INV-19), e o servidor revalida dono, hábito e dias no
confirm. Então `useInsights` recarrega tudo depois de aplicar em vez de mudar o
estado local: uma tela otimista mostraria um agendamento que o servidor pode ter
recusado. Recusar tem o mesmo peso visual de aceitar — interface em que aceitar é
fácil e recusar é escondido não pede decisão, coleta confirmação.

**O chat tem TRÊS estados, não dois.** Disponível, indisponível por motivo
declarado, e "não sei" — porque `/assistant/status` não respondeu. O terceiro
também bloqueia o envio: antes de separá-lo, `status` ficava `null`, `indisponivel`
dava `false`, e a pessoa digitava para falhar no envio. A tela fingia saber.

**O parse do SSE acumula num buffer.** Um `chunk` da rede não respeita fronteira de
evento — `{"tipo":"tex` chega separado de `to"}`. `JSON.parse` por chunk funciona
enquanto cada evento couber num pacote e quebra com mensagem longa, que é justo
quando o assistente é útil. `tests/assistente-stream.test.ts` fixa os dois lados:
evento partido entre pedaços, e vários eventos no mesmo pedaço.

**Modal guarda ID, não objeto.** `HabitHistoryModal` recebe o hábito derivado da
lista por id. Guardar o objeto era um retrato: depois de restaurar uma versão,
`loadHabits` atualizava a lista e o cabeçalho do modal continuava mostrando o
título antigo — a tela exibindo um estado que o servidor já não tinha.

**O painel guarda ID, não a conversa.** O servidor já persiste mensagens e ações
por usuário. O dashboard guarda no `sessionStorage` só o ID da conversa ativa,
sob chave por usuário, e relê o histórico da API. O provider acima das rotas
mantém o painel aberto na navegação sem criar outra fonte de verdade.

**Painel global exige invalidação global.** A rota continua montada atrás dele.
Uma ação aprovada anuncia a invalidação e o hook visível relê sua fonte; recusa
ou falha não disparam refresh. O evento não leva dados nem cria outro cache.

**Zerar `user` é o redirecionamento.** O `App` renderiza a `LoginPage` para
qualquer rota quando não há usuário. Não há chamada de navegação no handler de
401 de propósito — duas fontes de verdade para "está logado?" divergiriam.

## Comandos de validação

Uma camada só: este repositório não tem dependência externa para testar. A API
não precisa estar de pé — os testes dublam `fetch`.

```bash
npm ci                  # ou `npm ci --dry-run` para só validar peers
npx tsc -b --noEmit      # `npm run build` roda tsc; isto separa tipo de bundle
npm run lint
npm test                 # Vitest + jsdom
npm run build
```

`npm run verify` roda os quatro em ordem.

## Dívida declarada

Registrada aqui para não ser confundida com descuido:

- **3 avisos de `react-hooks/exhaustive-deps`** em `HabitCard.tsx` e
  `useHabits.ts`. Incluir as dependências que faltam nesses efeitos causa laço de
  renderização; consertar exige reescrever o fluxo de carregamento do cartão. O
  lint **não** roda com `--max-warnings=0` por causa disso — e é a única razão.
- **Cobertura visual parcial.** O provider/painel global do assistente tem teste de
  componente; `InsightsPage`, `ProposalCard`, `ActionCard` e `HabitHistoryModal`
  ainda dependem dos testes de contrato e não têm teste próprio de renderização.
- **Streaming por bloco, não token a token.** O servidor emite o texto inteiro
  quando a volta do modelo termina. A API suporta stream de verdade; ligá-lo é
  trabalho seguinte, em `habits-api`.

## Definição de pronto

- Cada invariante tocada tem teste que cita o número no nome.
- Toda invariante tem também um teste **adversário**: um que tenta violá-la e
  exige que seja barrada. Teste de caminho feliz não prova fronteira.
- **O gate local roda o que o CI roda.** A checagem 9 do `check-agent-docs.sh`
  compara os comandos `npm` do workflow com o `scripts/verify.sh`: o workflow é a
  fonte, o script é o derivado. Duas listas descrevendo a mesma coisa, sem nada
  comparando, foi como `npm install` no verify e `npm ci` no CI conviveram — e o
  CI ficou vermelho sem nenhuma camada local poder ver.
- **Filtre a exibição, nunca a captura.** `cmd 2>&1 | tee log | grep …`, e não
  `cmd | grep …`. Um flake da `habits-api` ficou sem diagnóstico porque o `grep` do
  turno descartou o NOME do teste que falhou — a evidência deixou de existir.
- **Antes de confiar num instrumento novo, calibre-o contra resultado conhecido.**
  Cinco defeitos desta safra foram instrumento certo em ambiente errado: `npm install`
  contra CI que usa `npm ci`, e screenshot escalado lido como 1:1 (que fez um botão
  funcionando parecer quebrado). E a quinta é na direção INVERSA: um cenário passou em
  Node puro e falhou deterministicamente sob Jest — o ambiente mais permissivo esconde
  o defeito, e parar nele dá medição correta com conclusão errada.
- **Asserção sobre EFEITO, nunca sobre chamada.** `resolves.toBeUndefined()` num helper
  que não faz nada passa para sempre. Vale em dobro para sugestão de revisor não medida.
- **`git commit` em `main`/`master` é recusado por hook.** `npm run hooks:install`
  instala `scripts/hooks/pre-commit`. Hook não é clonado, então a instalação é passo
  explícito — e a regra deixa de depender de conferir o branch.
- **Verificação nova tem caso vizinho.** Depois de escrever um gate, uma trava ou
  um guarda, construa o caso que ele **deveria** pegar e veja-o pegar — não o caso
  que motivou escrevê-lo, que já passa por construção. "Toda invariante tem teste
  adversário" vale para os gates também, e é onde ninguém pensa em aplicar: gate
  não é código de produção. Nove defeitos desta safra eram verificações que
  funcionavam no caso de origem e olhavam para a metade errada.
- `tsc -b --noEmit`, `lint` e `test` passam. Lint com **zero erros**.
- Contrato novo com a API entra na tabela acima, com o arquivo onde vive.

## Risco e revisão

- **Baixo:** texto, CSS, componente visual. Gates automáticos bastam.
- **Médio:** hooks, estado de página, chamadas novas à API.
- **Alto:** `lib/api/` inteiro — é onde vivem as três invariantes. Revisão humana.
