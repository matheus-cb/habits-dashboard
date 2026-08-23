import { apiClient, ApiError } from './client';
import { notifyUnauthorized } from './session';
import type {
  AssistantAction,
  AssistantEvent,
  AssistantStatus,
  ConversationDetail,
  ConversationSummary,
} from '@/types';

const API_BASE = (import.meta.env.VITE_API_URL as string) || 'http://localhost:3333/api/v1';

function token(): string | null {
  return localStorage.getItem('token') ?? sessionStorage.getItem('token');
}

/**
 * O cliente do assistente.
 *
 * ## Por que `fetch` em stream e não `EventSource`
 *
 * O `EventSource` do navegador **não aceita cabeçalhos**, então o token teria de ir
 * na URL — e token em URL entra em log de servidor e em histórico do navegador. A
 * alternativa seria cookie, e cookie neste app significaria CSRF a resolver: um
 * problema novo para não usar cabeçalho.
 *
 * `fetch` aceita `Authorization` e o corpo pode ser lido em pedaços. Custa fazer o
 * parse do formato SSE à mão, que são vinte linhas, e é o preço certo.
 *
 * ## Por que o parse acumula num buffer
 *
 * Um `chunk` da rede não respeita fronteira de evento: `{"tipo":"tex` pode chegar
 * separado de `to"}`. Fazer `JSON.parse` por chunk funciona no caminho felizardo em
 * que cada evento cabe num pacote, e falha em produção com mensagem longa. O buffer
 * acumula e só consome bloco completo (terminado em linha vazia).
 */
export const assistantApi = {
  async status(): Promise<AssistantStatus> {
    const resposta = await apiClient<{ data: AssistantStatus }>('/assistant/status');
    return resposta.data;
  },

  async conversas(): Promise<ConversationSummary[]> {
    const resposta = await apiClient<{ data: ConversationSummary[] }>('/assistant/conversations');
    return resposta.data;
  },

  async conversa(id: string): Promise<ConversationDetail> {
    const resposta = await apiClient<{ data: ConversationDetail }>(
      `/assistant/conversations/${id}`
    );
    return resposta.data;
  },

  /** Aprova ou recusa. Requisição curta e com status — a interface precisa saber. */
  async decidir(
    actionId: string,
    aprovar: boolean
  ): Promise<{ conversationId: string; status: AssistantAction['status'] }> {
    const resposta = await apiClient<{
      data: { conversationId: string; status: AssistantAction['status'] };
    }>(`/assistant/actions/${actionId}/${aprovar ? 'approve' : 'reject'}`, { method: 'POST' });
    return resposta.data;
  },

  enviar(
    corpo: { mensagem: string; conversationId?: string },
    aoReceber: (evento: AssistantEvent) => void,
    sinal?: AbortSignal
  ): Promise<void> {
    return streamar('/assistant/messages', corpo, aoReceber, sinal);
  },

  retomar(
    conversationId: string,
    aoReceber: (evento: AssistantEvent) => void,
    sinal?: AbortSignal
  ): Promise<void> {
    return streamar(`/assistant/conversations/${conversationId}/resume`, {}, aoReceber, sinal);
  },
};

async function streamar(
  endpoint: string,
  corpo: unknown,
  aoReceber: (evento: AssistantEvent) => void,
  sinal?: AbortSignal
): Promise<void> {
  const jwt = token();
  const resposta = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(corpo),
    signal: sinal,
  });

  // O erro pode chegar como resposta normal (antes do stream começar) ou como
  // evento (depois). Este ramo cobre o primeiro caso, e é onde o 401 e o 429
  // aparecem — os dois acontecem antes de qualquer token ser gerado.
  if (!resposta.ok) {
    // INV-21, igual ao `apiClient`: o aviso vem antes do throw.
    if (resposta.status === 401) notifyUnauthorized();

    const dados = (await resposta.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(dados.message ?? 'O assistente não respondeu.', resposta.status, dados);
  }

  if (!resposta.body) {
    throw new ApiError('O navegador não entregou o corpo em stream.', 500);
  }

  const leitor = resposta.body.getReader();
  const decodificador = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;

    buffer += decodificador.decode(value, { stream: true });

    // Blocos SSE terminam em linha vazia. Consome só os COMPLETOS e devolve o
    // resto ao buffer — um evento partido entre dois chunks é o caso normal, não
    // a exceção.
    let corte = buffer.indexOf('\n\n');
    while (corte !== -1) {
      const bloco = buffer.slice(0, corte);
      buffer = buffer.slice(corte + 2);

      const linha = bloco.split('\n').find((l) => l.startsWith('data: '));
      if (linha) {
        try {
          aoReceber(JSON.parse(linha.slice(6)) as AssistantEvent);
        } catch {
          // Bloco malformado é descartado em silêncio de propósito: derrubar o
          // stream por um evento ilegível perderia todos os seguintes, que estão
          // bem. O `fim` é o que a interface espera; a ausência dele já indica
          // problema.
        }
      }

      corte = buffer.indexOf('\n\n');
    }
  }
}
