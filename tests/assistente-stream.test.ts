import { describe, expect, it, vi } from 'vitest';
import { assistantApi } from '@/lib/api/assistant';
import type { AssistantEvent } from '@/types';

/**
 * O parse do stream do assistente.
 *
 * ## Por que isto merece teste próprio
 *
 * É a única parte do cliente com um defeito que **não aparece em uso normal**: um
 * `chunk` da rede não respeita fronteira de evento, e um parse por chunk funciona
 * enquanto cada evento couber num pacote. Ele quebra com mensagem longa, que é
 * justamente o caso em que o assistente é útil.
 *
 * O caso adversário aqui não é um ataque — é a rede se comportando como rede.
 */

/** Um corpo de resposta que entrega os pedaços que eu escolher. */
function corpoEmPedacos(pedacos: string[]): ReadableStream<Uint8Array> {
  const codificador = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i >= pedacos.length) {
        controller.close();
        return;
      }
      controller.enqueue(codificador.encode(pedacos[i]!));
      i += 1;
    },
  });
}

function respostaComStream(pedacos: string[]) {
  return {
    ok: true,
    status: 200,
    body: corpoEmPedacos(pedacos),
    json: async () => ({}),
  } as unknown as Response;
}

function evento(objeto: unknown): string {
  return `data: ${JSON.stringify(objeto)}\n\n`;
}

async function coletar(pedacos: string[]): Promise<AssistantEvent[]> {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaComStream(pedacos)));
  const recebidos: AssistantEvent[] = [];
  await assistantApi.enviar({ mensagem: 'oi' }, (e) => recebidos.push(e));
  return recebidos;
}

describe('o parse do stream monta os eventos', () => {
  it('lê eventos que chegam um por pedaço', async () => {
    const recebidos = await coletar([
      evento({ tipo: 'inicio', conversationId: 'c1' }),
      evento({ tipo: 'texto', delta: 'Você tem 3 hábitos.' }),
      evento({ tipo: 'fim', motivo: 'completo' }),
    ]);

    expect(recebidos.map((e) => e.tipo)).toEqual(['inicio', 'texto', 'fim']);
  });

  it('adversário — evento PARTIDO entre dois pedaços é montado, não perdido', async () => {
    // O defeito que este arquivo existe para pegar. `JSON.parse` por chunk
    // estouraria aqui, e o `catch` que descarta bloco malformado engoliria o
    // evento em silêncio — o texto do assistente simplesmente não apareceria.
    const inteiro = evento({ tipo: 'texto', delta: 'uma resposta longa do assistente' });
    const meio = Math.floor(inteiro.length / 2);

    const recebidos = await coletar([
      inteiro.slice(0, meio),
      inteiro.slice(meio),
      evento({ tipo: 'fim', motivo: 'completo' }),
    ]);

    expect(recebidos).toEqual([
      { tipo: 'texto', delta: 'uma resposta longa do assistente' },
      { tipo: 'fim', motivo: 'completo' },
    ]);
  });

  it('adversário — vários eventos no MESMO pedaço saem todos', async () => {
    // O outro lado do mesmo problema: um pedaço pode conter três eventos. Um
    // parse que consumisse só o primeiro perderia dois sem erro nenhum.
    const juntos =
      evento({ tipo: 'ferramenta', nome: 'consultar', resumo: 'listar hábitos' }) +
      evento({ tipo: 'resultado', nome: 'consultar', linhas: 3 }) +
      evento({ tipo: 'texto', delta: 'São 3.' });

    const recebidos = await coletar([juntos, evento({ tipo: 'fim', motivo: 'completo' })]);

    expect(recebidos.map((e) => e.tipo)).toEqual(['ferramenta', 'resultado', 'texto', 'fim']);
  });

  it('adversário — bloco malformado é descartado e os seguintes continuam', async () => {
    // Derrubar o stream por um evento ilegível perderia todos os posteriores, que
    // estão bem. O descarte é silencioso de propósito, e o `fim` é o que a
    // interface usa para saber que terminou.
    const recebidos = await coletar([
      'data: {isso nao e json}\n\n',
      evento({ tipo: 'texto', delta: 'ainda funciona' }),
      evento({ tipo: 'fim', motivo: 'completo' }),
    ]);

    expect(recebidos).toEqual([
      { tipo: 'texto', delta: 'ainda funciona' },
      { tipo: 'fim', motivo: 'completo' },
    ]);
  });

  it('INV-34: o evento `acao` carrega o que a pessoa precisa para decidir', async () => {
    // A fronteira chegando ao cliente. Sem `resumo`, o cartão mostraria só a
    // chamada HTTP — que não é uma decisão informada.
    const recebidos = await coletar([
      evento({
        tipo: 'acao',
        acao: {
          id: 'a1',
          metodo: 'DELETE',
          path: '/api/v1/habits/h1',
          corpo: null,
          resumo: 'Apaga o hábito "Correr". Dá para desfazer depois.',
          status: 'pending',
          expiresAt: '2026-08-23T23:00:00.000Z',
        },
      }),
      evento({ tipo: 'fim', motivo: 'aguardando_aprovacao' }),
    ]);

    const acao = recebidos[0];
    expect(acao).toMatchObject({ tipo: 'acao' });
    expect((acao as { acao: { resumo: string; status: string } }).acao.resumo).toContain('Apaga');
    // `pending` é o que garante que nada aconteceu ainda.
    expect((acao as { acao: { status: string } }).acao.status).toBe('pending');
    expect(recebidos.at(-1)).toEqual({ tipo: 'fim', motivo: 'aguardando_aprovacao' });
  });
});

describe('o stream trata erro que chega ANTES de começar', () => {
  it('INV-21: 401 derruba a sessão e lança', async () => {
    // O aviso vem antes do throw, igual ao `apiClient`. Se viesse depois, um
    // `catch` da tela engoliria o erro e a pessoa seguiria numa tela autenticada
    // com credencial recusada.
    const { notifyUnauthorized } = await import('@/lib/api/session');
    const espiao = vi.fn();
    const { onUnauthorized } = await import('@/lib/api/session');
    onUnauthorized(espiao);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Invalid token' }),
      } as unknown as Response)
    );

    await expect(assistantApi.enviar({ mensagem: 'oi' }, () => undefined)).rejects.toThrow(
      /Invalid token/
    );
    expect(espiao).toHaveBeenCalled();
    expect(notifyUnauthorized).toBeDefined();
  });

  it('429 do teto diário lança com a mensagem do servidor', async () => {
    // A mensagem importa: "Teto diário atingido, volta à meia-noite UTC" diz o que
    // fazer. Um "erro 429" genérico não.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: 'Teto diário do assistente atingido (120000 tokens).' }),
      } as unknown as Response)
    );

    await expect(assistantApi.enviar({ mensagem: 'oi' }, () => undefined)).rejects.toThrow(
      /Teto diário/
    );
  });
});
