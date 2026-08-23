@AGENTS.md

## Claude Code

Só a mecânica desta ferramenta; as regras do projeto estão no arquivo importado
acima.

- **Alto risco:** em `src/lib/api/` use plan mode antes de editar — é onde vivem
  as três invariantes deste repositório.
- **Preview:** o dev server sobe em `localhost:3000` e espera a API em
  `localhost:3333`. Sem a API de pé a tela de login carrega e o login falha; isso
  é o comportamento correto, não um defeito do dashboard.
- **Testes não precisam da API.** A suíte dubla `fetch`. Se um teste novo passar a
  exigir servidor de pé, ele está no repositório errado — vai para a Camada 2 da
  `habits-api`.
