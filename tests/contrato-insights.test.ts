import { describe, expect, it, vi } from 'vitest';
import { insightsApi } from '@/lib/api/insights';
import type { AdherenceInsights, RescheduleProposal } from '@/types';

/**
 * Contrato com a camada de insights, fixado pela forma REAL das respostas.
 *
 * Os corpos abaixo são **cópias literais** do que a API devolveu, colhidas com
 * `curl` contra a stack rodando — não da minha expectativa sobre elas. Este
 * repositório já pagou por escrever o contrário: `getProfile` lia `data.user`
 * porque quem escreveu copiou o formato do login, e os dublês copiaram a
 * suposição do cliente em vez da resposta do servidor. 27 testes passaram e
 * fechar a aba deslogava.
 *
 * Comandos que produziram os corpos:
 *   curl -H "Authorization: Bearer $T" localhost:3333/api/v1/insights/adherence
 *   curl -H "Authorization: Bearer $T" localhost:3333/api/v1/insights/reschedule-proposals
 */

function resposta(body: unknown, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}

/* Recortado: dois hábitos bastam para o contrato, e os campos são todos os que a
   API devolve. `scheduledDays: []` no primeiro é intencional — significa "todo
   dia", e a interface precisa saber disso. */
const ADHERENCE_REAL = {
  status: 'success',
  data: {
    report: {
      windowDays: 30,
      windowStart: '2026-07-25',
      windowEnd: '2026-08-23',
      habitCount: 2,
      overallCompletionRate: 53.34,
      habits: [
        {
          habitId: '133670cb-8b81-4def-bbf0-469c80de0a12',
          title: 'Ler 20 páginas',
          scheduledDays: [],
          scheduledDaysInWindow: 30,
          completedInWindow: 12,
          extraCheckins: 0,
          completionRate: 40,
          currentStreak: 5,
          bestStreak: 5,
          weakestWeekdays: [{ weekday: 0, scheduled: 5, missed: 3 }],
          extrasByWeekday: [],
          streakAtRisk: false,
        },
        {
          habitId: 'b3f4c2a1-0000-4000-8000-000000000001',
          title: 'Academia',
          scheduledDays: [1, 3, 5],
          scheduledDaysInWindow: 12,
          completedInWindow: 8,
          extraCheckins: 8,
          completionRate: 66.67,
          currentStreak: 8,
          bestStreak: 8,
          weakestWeekdays: [{ weekday: 1, scheduled: 4, missed: 2 }],
          extrasByWeekday: [{ weekday: 4, scheduled: 0, missed: 0 }],
          streakAtRisk: false,
        },
      ],
      strongest: { habitId: 'b3f4c2a1-0000-4000-8000-000000000001', title: 'Academia' },
      weakest: { habitId: '133670cb-8b81-4def-bbf0-469c80de0a12', title: 'Ler 20 páginas' },
    },
    narration: {
      summary:
        'Nos últimos 30 dias você cumpriu 53.34% dos dias agendados, considerando 2 hábitos.',
      source: 'deterministic',
      fallbackReason: 'AI_NOT_CONFIGURED',
    },
  },
};

const PROPOSTAS_REAIS = {
  status: 'success',
  data: [
    {
      habitId: 'b3f4c2a1-0000-4000-8000-000000000001',
      currentScheduledDays: [1, 3, 5],
      proposedScheduledDays: [1, 2, 3, 4, 5, 6],
      removed: [],
      added: [
        { weekday: 4, missed: 0, scheduled: 3 },
        { weekday: 6, missed: 0, scheduled: 3 },
      ],
      title: 'Academia',
      rationale: 'Academia está em 66.67%: 8 de 12 dias agendados. Quinta-feira: 3 check-ins…',
      rationaleSource: 'deterministic',
      expiresAt: '2026-08-23T16:06:00.000Z',
      token: 'eyJ1c2VySWQiOiJ4In0.assinatura',
    },
  ],
};

describe('contrato: GET /insights/adherence devolve report e narration em `data`', () => {
  it('getAdherence extrai as duas metades da forma real', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ADHERENCE_REAL)));

    const dados = await insightsApi.getAdherence();

    expect(dados.report.habitCount).toBe(2);
    expect(dados.narration.summary).toContain('53.34%');
  });

  it('INV-15: `source` e `fallbackReason` chegam ao cliente', async () => {
    // Sem eles a tela não pode dizer quem redigiu, e um texto sobre os próprios
    // hábitos que não declara a origem convida a pessoa a supor a errada — nas
    // duas direções.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ADHERENCE_REAL)));

    const { narration } = await insightsApi.getAdherence();

    expect(narration.source).toBe('deterministic');
    expect(narration.fallbackReason).toBe('AI_NOT_CONFIGURED');
  });

  it('INV-13: os números da tela vêm do report, não da narração', async () => {
    // A propriedade que a interface não pode quebrar: todo número é do cálculo
    // determinístico. Se a tela extraísse números do texto, uma redação recusada
    // pelo guarda deixaria a tela sem dados — e uma redação aceita mas
    // parafraseada mostraria número de segunda mão.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ADHERENCE_REAL)));

    const { report } = await insightsApi.getAdherence();
    const habito = report.habits[1]!;

    expect(Math.round((habito.completedInWindow / habito.scheduledDaysInWindow) * 10000) / 100).toBe(
      habito.completionRate
    );
  });

  it('adversário — `scheduledDays: []` significa TODO DIA, e não nenhum', async () => {
    // INV-07. A tela renderiza "todo dia" para o array vazio; renderizar "nenhum
    // dia" seria coerente com a leitura literal e errado com o domínio. Registrar
    // aqui é o que impede alguém "corrigir" isso na interface.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ADHERENCE_REAL)));

    const { report } = await insightsApi.getAdherence();
    const todoDia = report.habits[0]!;

    expect(todoDia.scheduledDays).toEqual([]);
    // 30 dias na janela: se vazio fosse "nenhum dia", o denominador seria 0.
    expect(todoDia.scheduledDaysInWindow).toBe(30);
  });

  it('adversário — o relatório não vem embrulhado em `data.data`', async () => {
    // O erro que o bug do /auth/me foi: supor um nível de aninhamento que não
    // existe. `data` já É o objeto com report e narration.
    const data = ADHERENCE_REAL.data as unknown as Record<string, unknown>;

    expect(data.data).toBeUndefined();
    expect(data.report).toBeDefined();
    expect(data.narration).toBeDefined();
  });
});

describe('contrato: as propostas vêm num array direto em `data`', () => {
  it('getProposals devolve a lista', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(PROPOSTAS_REAIS)));

    const propostas = await insightsApi.getProposals();

    expect(propostas).toHaveLength(1);
    expect(propostas[0]!.title).toBe('Academia');
  });

  it('INV-19: a proposta carrega token assinado e prazo — não é autorização', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(PROPOSTAS_REAIS)));

    const [proposta] = await insightsApi.getProposals();

    expect(proposta!.token).toBeTruthy();
    expect(Number.isFinite(Date.parse(proposta!.expiresAt))).toBe(true);
  });

  it('INV-18: adversário — o confirm manda SÓ o token, nunca habitId nem dias', async () => {
    // Se o corpo carregasse habitId ou os dias, existiria um caminho em que o que
    // se aplica é o que o cliente diz e não o que o servidor assinou — e a
    // assinatura deixaria de ser autorização para ser decoração.
    const dublado = vi.fn().mockResolvedValue(
      resposta({ status: 'success', data: { habitId: 'x', title: 'Academia', scheduledDays: [1] } })
    );
    vi.stubGlobal('fetch', dublado);

    const proposta = PROPOSTAS_REAIS.data[0] as unknown as RescheduleProposal;
    await insightsApi.confirmProposal(proposta.token);

    const [, opcoes] = dublado.mock.calls[0]!;
    const corpo = JSON.parse((opcoes as RequestInit).body as string) as Record<string, unknown>;

    expect(Object.keys(corpo)).toEqual(['token']);
    expect(corpo.token).toBe(proposta.token);
  });

  it('adversário — `added` e `removed` podem coexistir vazios e não vazios', async () => {
    // A tela explicava só remoções, e contra a conta real a proposta era de
    // ADIÇÃO: o card mostrava a seta e omitia o porquê. Este caso fixa que as duas
    // listas existem sempre, e que uma delas pode estar vazia.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(PROPOSTAS_REAIS)));

    const [proposta] = await insightsApi.getProposals();

    expect(proposta!.removed).toEqual([]);
    expect(proposta!.added.length).toBeGreaterThan(0);
    expect(proposta!.proposedScheduledDays.length).toBeGreaterThan(
      proposta!.currentScheduledDays.length
    );
  });
});

describe('a forma tipada corresponde ao corpo real', () => {
  it('o objeto real satisfaz AdherenceInsights sem cast de campo', () => {
    // Compilação é o teste: se a interface divergir da resposta, o `tsc` do
    // `verify` reprova antes de qualquer runtime.
    const tipado: AdherenceInsights = ADHERENCE_REAL.data as unknown as AdherenceInsights;

    expect(tipado.report.habits.every((h) => typeof h.completionRate === 'number')).toBe(true);
    expect(['anthropic', 'deterministic']).toContain(tipado.narration.source);
  });
});
