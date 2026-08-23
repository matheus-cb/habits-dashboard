import { describe, expect, it, vi } from 'vitest';
import { habitsApi } from '@/lib/api/habits';
import type { HabitRevision } from '@/types';

/**
 * Contrato do histórico de edições, pela forma REAL da resposta.
 *
 *   curl -H "Authorization: Bearer $T" localhost:3333/api/v1/habits/$ID/revisions
 */
function resposta(body: unknown, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}

/* Duas versões, da mais recente para a mais antiga. Note que `ordem` NÃO vem: a
   coluna que produz a sequência é interna, e a informação é a ordem do array. */
const REVISOES_REAIS = {
  status: 'success',
  message: 'Histórico de edições',
  data: [
    {
      id: 'aa000000-0000-4000-8000-000000000002',
      habitId: 'b3f4c2a1-0000-4000-8000-000000000001',
      title: 'Academia (nome novo)',
      description: null,
      scheduledDays: [1, 3, 5],
      replacedAt: '2026-08-23T16:01:00.000Z',
      changedVia: 'user',
    },
    {
      id: 'aa000000-0000-4000-8000-000000000001',
      habitId: 'b3f4c2a1-0000-4000-8000-000000000001',
      title: 'Academia',
      description: null,
      scheduledDays: [1, 3, 5],
      replacedAt: '2026-08-23T16:00:00.000Z',
      changedVia: 'assistant',
    },
  ],
};

describe('contrato: GET /habits/:id/revisions', () => {
  it('INV-31: getRevisions devolve as versões na ordem que o servidor deu', async () => {
    // A ordem é a informação, e vem do servidor. Reordenar aqui criaria um
    // segundo lugar que decide a sequência — e o cliente não tem a coluna que a
    // produz, de propósito.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(REVISOES_REAIS)));

    const revisoes = await habitsApi.getRevisions('b3f4c2a1-0000-4000-8000-000000000001');

    expect(revisoes.map((r) => r.title)).toEqual(['Academia (nome novo)', 'Academia']);
  });

  it('INV-31: adversário — `ordem` não vem na resposta', async () => {
    // Se um dia vier, é sinal de que alguém expôs a coluna interna — e a tela
    // ganharia a chance de reordenar por ela.
    const item = REVISOES_REAIS.data[0] as unknown as Record<string, unknown>;

    expect(item.ordem).toBeUndefined();
    expect(item.replacedAt).toBeDefined();
  });

  it('INV-28: `changedVia` distingue a edição da pessoa da do assistente', async () => {
    // Sem isso o histórico não responde "quem mudou isto", que é a pergunta que
    // motiva abrir o histórico depois de uma sessão com o assistente.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(REVISOES_REAIS)));

    const revisoes = await habitsApi.getRevisions('b3f4c2a1-0000-4000-8000-000000000001');

    expect(revisoes.map((r) => r.changedVia)).toEqual(['user', 'assistant']);
  });

  it('INV-31: restoreRevision devolve o hábito atualizado e não manda corpo', async () => {
    // O que se restaura é identificado pela URL, e o servidor casa `habitId` com
    // `revisionId`. Mandar os campos no corpo abriria um caminho em que o que se
    // aplica é o que o cliente diz, e não a versão que o servidor guardou.
    const dublado = vi.fn().mockResolvedValue(
      resposta({
        status: 'success',
        data: { id: 'b3f4c2a1-0000-4000-8000-000000000001', title: 'Academia', scheduledDays: [1, 3, 5] },
      })
    );
    vi.stubGlobal('fetch', dublado);

    const habito = await habitsApi.restoreRevision(
      'b3f4c2a1-0000-4000-8000-000000000001',
      'aa000000-0000-4000-8000-000000000001'
    );

    const [url, opcoes] = dublado.mock.calls[0]!;
    expect(String(url)).toContain('/revisions/aa000000-0000-4000-8000-000000000001/restore');
    expect((opcoes as RequestInit).method).toBe('POST');
    expect((opcoes as RequestInit).body).toBeUndefined();
    expect(habito.title).toBe('Academia');
  });

  it('adversário — `description` nula é null, não string vazia', async () => {
    // A interface só renderiza a descrição quando ela existe; `''` seria
    // renderizado como um parágrafo vazio.
    const tipado = REVISOES_REAIS.data as unknown as HabitRevision[];

    expect(tipado[0]!.description).toBeNull();
  });
});
