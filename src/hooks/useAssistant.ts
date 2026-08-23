import { useCallback, useEffect, useRef, useState } from 'react';
import { assistantApi } from '@/lib/api/assistant';
import type {
  AssistantAction,
  AssistantEvent,
  AssistantMessage,
  AssistantStatus,
  ConversationSummary,
} from '@/types';

/** Uma linha da conversa, do ponto de vista da tela. */
export type LinhaDaConversa =
  | { tipo: 'mensagem'; dados: AssistantMessage }
  | { tipo: 'atividade'; texto: string; resultado?: string }
  | { tipo: 'acao'; dados: AssistantAction }
  | { tipo: 'aviso'; texto: string };

export interface EstadoDoAssistente {
  /** `null` enquanto carrega. Ver `falhaDeStatus` para o caso de NÃO ter carregado. */
  status: AssistantStatus | null;
  /**
   * Por que o status não pôde ser lido — servidor fora, rota ausente, rede.
   *
   * Separado de `status.disponivel` de propósito: "o assistente disse que está
   * indisponível" e "não consegui perguntar" são estados diferentes, e tratá-los
   * como o mesmo faz a tela fingir que está tudo bem quando ela não sabe. Era o
   * comportamento antes desta separação: `status` ficava `null`, `indisponivel`
   * dava `false`, e a pessoa digitava para falhar no envio.
   */
  falhaDeStatus: string | null;
  conversas: ConversationSummary[];
  conversaAtual: string | null;
  linhas: LinhaDaConversa[];
  pensando: boolean;
  erro: string | null;
  enviar: (mensagem: string) => Promise<void>;
  decidir: (acao: AssistantAction, aprovar: boolean) => Promise<void>;
  novaConversa: () => void;
  abrirConversa: (id: string) => Promise<void>;
  cancelar: () => void;
}

/**
 * O estado do chat.
 *
 * ## Por que o texto acumula numa linha e não vira uma linha por evento
 *
 * O servidor emite `texto` por bloco. Se cada evento virasse uma mensagem, uma
 * resposta em três blocos apareceria como três mensagens do assistente — e a
 * pessoa leria como três respostas.
 *
 * ## Por que a atividade de ferramenta fica visível
 *
 * "Consultando: quais hábitos estão ativos" durante a espera é a diferença entre um
 * assistente que parece travado e um que parece trabalhando. E é honesto: mostra
 * que ele foi ler os dados em vez de responder de memória — o que é a propriedade
 * que este projeto inteiro sustenta.
 *
 * ## Por que aprovar recarrega e depois retoma
 *
 * `decidir` devolve status HTTP, então a interface sabe se a escrita deu certo. Só
 * depois disso o stream de retomada abre. Juntar as duas faria a pessoa esperar o
 * assistente terminar para descobrir se a ação funcionou.
 */
export function useAssistant(): EstadoDoAssistente {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [falhaDeStatus, setFalhaDeStatus] = useState<string | null>(null);
  const [conversas, setConversas] = useState<ConversationSummary[]>([]);
  const [conversaAtual, setConversaAtual] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<LinhaDaConversa[]>([]);
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const abortar = useRef<AbortController | null>(null);

  useEffect(() => {
    void assistantApi
      .status()
      .then((dados) => {
        setStatus(dados);
        setFalhaDeStatus(null);
      })
      .catch((e: unknown) => {
        setStatus(null);
        setFalhaDeStatus(
          e instanceof Error ? e.message : 'Não foi possível falar com o servidor.'
        );
      });
    void assistantApi.conversas().then(setConversas).catch(() => undefined);
  }, []);

  const consumir = useCallback((evento: AssistantEvent) => {
    setLinhas((atuais) => {
      switch (evento.tipo) {
        case 'texto': {
          const ultima = atuais.at(-1);
          // Acumula no bloco do assistente que está sendo escrito. `atividade`
          // entre dois `texto` interrompe o acúmulo de propósito: o texto depois
          // de uma consulta é uma fala nova, não continuação da anterior.
          if (ultima?.tipo === 'mensagem' && ultima.dados.papel === 'assistant') {
            return [
              ...atuais.slice(0, -1),
              {
                tipo: 'mensagem',
                dados: { ...ultima.dados, texto: ultima.dados.texto + evento.delta },
              },
            ];
          }
          return [
            ...atuais,
            {
              tipo: 'mensagem',
              dados: { id: `local-${atuais.length}`, papel: 'assistant', texto: evento.delta },
            },
          ];
        }
        case 'ferramenta':
          return [...atuais, { tipo: 'atividade', texto: evento.resumo }];
        case 'resultado': {
          const ultima = atuais.at(-1);
          if (ultima?.tipo !== 'atividade') return atuais;
          return [
            ...atuais.slice(0, -1),
            {
              ...ultima,
              resultado: evento.erro
                ? `não deu: ${evento.erro}`
                : `${evento.linhas ?? 0} ${evento.linhas === 1 ? 'linha' : 'linhas'}`,
            },
          ];
        }
        case 'acao':
          return [...atuais, { tipo: 'acao', dados: evento.acao }];
        case 'erro':
          return [...atuais, { tipo: 'aviso', texto: evento.mensagem }];
        default:
          return atuais;
      }
    });

    if (evento.tipo === 'inicio') setConversaAtual(evento.conversationId);
  }, []);

  const enviar = useCallback(
    async (mensagem: string) => {
      setErro(null);
      setPensando(true);
      setLinhas((atuais) => [
        ...atuais,
        { tipo: 'mensagem', dados: { id: `local-user-${atuais.length}`, papel: 'user', texto: mensagem } },
      ]);

      const controlador = new AbortController();
      abortar.current = controlador;

      try {
        await assistantApi.enviar(
          { mensagem, conversationId: conversaAtual ?? undefined },
          consumir,
          controlador.signal
        );
        // O teto de hoje mudou: cada mensagem gasta. Recarregar aqui mantém o
        // indicador honesto sem a pessoa recarregar a página.
        setStatus(await assistantApi.status());
        setConversas(await assistantApi.conversas());
      } catch (e: unknown) {
        if (controlador.signal.aborted) return;
        setErro(e instanceof Error ? e.message : 'O assistente não respondeu.');
      } finally {
        setPensando(false);
        abortar.current = null;
      }
    },
    [conversaAtual, consumir]
  );

  const decidir = useCallback(
    async (acao: AssistantAction, aprovar: boolean) => {
      setErro(null);
      try {
        const decisao = await assistantApi.decidir(acao.id, aprovar);

        // O cartão muda de estado na hora: a pessoa vê o efeito do clique antes
        // de o assistente voltar a falar.
        setLinhas((atuais) =>
          atuais.map((linha) =>
            linha.tipo === 'acao' && linha.dados.id === acao.id
              ? { tipo: 'acao', dados: { ...linha.dados, status: decisao.status } }
              : linha
          )
        );

        if (decisao.status === 'failed') {
          setErro('A ação foi aprovada e falhou ao executar. Nada foi alterado.');
        }

        setPensando(true);
        const controlador = new AbortController();
        abortar.current = controlador;
        await assistantApi.retomar(decisao.conversationId, consumir, controlador.signal);
        setStatus(await assistantApi.status());
      } catch (e: unknown) {
        setErro(e instanceof Error ? e.message : 'Não foi possível decidir.');
      } finally {
        setPensando(false);
        abortar.current = null;
      }
    },
    [consumir]
  );

  const novaConversa = useCallback(() => {
    abortar.current?.abort();
    setConversaAtual(null);
    setLinhas([]);
    setErro(null);
  }, []);

  const abrirConversa = useCallback(async (id: string) => {
    abortar.current?.abort();
    setErro(null);
    try {
      const detalhe = await assistantApi.conversa(id);
      setConversaAtual(detalhe.id);

      // Reconstrói as linhas do histórico. As ações entram na ordem em que
      // aparecem, e as pendentes continuam decidíveis — recarregar a página não
      // deve perder uma aprovação em aberto.
      const doHistorico: LinhaDaConversa[] = detalhe.mensagens
        .filter((m) => m.papel !== 'ferramenta' && m.texto.length > 0)
        .map((m) => ({ tipo: 'mensagem' as const, dados: m }));

      setLinhas([
        ...doHistorico,
        ...detalhe.acoes.map((acao) => ({ tipo: 'acao' as const, dados: acao })),
      ]);
    } catch (e: unknown) {
      setErro(e instanceof Error ? e.message : 'Não foi possível abrir a conversa.');
    }
  }, []);

  const cancelar = useCallback(() => {
    abortar.current?.abort();
    setPensando(false);
  }, []);

  return {
    status,
    falhaDeStatus,
    conversas,
    conversaAtual,
    linhas,
    pensando,
    erro,
    enviar,
    decidir,
    novaConversa,
    abrirConversa,
    cancelar,
  };
}
