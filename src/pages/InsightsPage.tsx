import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useInsights } from '@/hooks/useInsights';
import ProposalCard from '@/components/ProposalCard';
import type { HabitAdherence } from '@/types';

const NOMES_DE_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function corDaTaxa(taxa: number): string {
  if (taxa >= 70) return 'text-green-600';
  if (taxa >= 40) return 'text-amber-600';
  return 'text-red-600';
}

function corDaBarra(taxa: number): string {
  if (taxa >= 70) return 'bg-green-500';
  if (taxa >= 40) return 'bg-amber-500';
  return 'bg-red-500';
}

/**
 * A tela da camada de insights.
 *
 * Ela existe porque a camada de IA da API não tinha superfície em nenhum cliente:
 * `GET /insights/adherence` e as propostas assinadas só eram alcançáveis por
 * terminal ou pelo MCP. "A IA sugere, o código valida, a decisão é do usuário" é
 * uma fronteira que precisa ser **vista** para valer como garantia.
 *
 * Três coisas que a tela faz de propósito, e que são a fronteira em pixels:
 *
 * 1. **Declara quem redigiu.** O rótulo de `narration.source` fica ao lado do
 *    texto, sempre — INV-15. Sem `ANTHROPIC_API_KEY` a API devolve um resumo
 *    determinístico e continua íntegra; a tela diz isso em vez de deixar a pessoa
 *    supor que houve modelo.
 * 2. **Separa número de texto.** Os números vêm do relatório determinístico
 *    (INV-13) e são renderizados a partir dele, nunca extraídos da narração. Se a
 *    redação falhar ou for recusada pelo guarda, os números continuam na tela.
 * 3. **Não aplica nada sozinha.** Ver `ProposalCard`.
 */
export default function InsightsPage() {
  const { user, logout } = useAuth();
  const { insights, proposals, loading, error, applying, refresh, confirm } = useInsights();
  const [recusadas, setRecusadas] = useState<string[]>([]);

  const visiveis = useMemo(
    () => proposals.filter((p) => !recusadas.includes(p.habitId)),
    [proposals, recusadas]
  );

  const ordenados = useMemo<HabitAdherence[]>(() => {
    if (!insights) return [];
    return [...insights.report.habits].sort((a, b) => a.completionRate - b.completionRate);
  }, [insights]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4" />
          <p className="text-gray-600">Carregando insights…</p>
        </div>
      </div>
    );
  }

  const relatorio = insights?.report;
  const narracao = insights?.narration;
  const semDadosNaJanela = !relatorio || relatorio.habits.every((h) => h.scheduledDaysInWindow === 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link to="/" className="text-purple-600 hover:text-purple-700 font-medium">
              ← Hábitos
            </Link>
            <h1 className="text-xl font-bold text-gray-900">Insights</h1>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-500 hidden sm:inline">{user?.name}</span>
            <button onClick={logout} className="text-gray-500 hover:text-gray-700">
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* O erro fica no topo e NÃO substitui a tela: uma proposta recusada pelo
            servidor não deve apagar o relatório que continua válido. */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-4">
            <p className="text-sm text-red-700">{error}</p>
            <button
              onClick={() => void refresh()}
              className="shrink-0 text-sm text-red-700 underline hover:no-underline"
            >
              Tentar de novo
            </button>
          </div>
        )}

        {semDadosNaJanela ? (
          <div className="bg-white rounded-xl shadow-sm p-8 text-center">
            <p className="text-gray-600 mb-2">Ainda não há dias agendados nesta janela.</p>
            {/* Explicar o vazio em vez de mostrar 0%: a janela nunca começa antes
                da criação do hábito (INV-06), então um hábito criado hoje tem
                denominador zero — e "0%" ali seria um número falso, não vazio. */}
            <p className="text-sm text-gray-500">
              A janela de 30 dias nunca começa antes da criação do hábito. Agende dias e registre
              check-ins que a aderência aparece aqui.
            </p>
            <Link
              to="/"
              className="inline-block mt-4 text-purple-600 hover:text-purple-700 font-medium"
            >
              Ir para os hábitos →
            </Link>
          </div>
        ) : (
          <>
            {/* ── Resumo redigido ─────────────────────────────────────────── */}
            {narracao && (
              <section className="bg-white rounded-xl shadow-sm p-6">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <h2 className="text-lg font-semibold text-gray-900">
                    Últimos {relatorio!.windowDays} dias
                  </h2>
                  <span
                    className={`shrink-0 text-xs px-2 py-1 rounded-full font-medium ${
                      narracao.source === 'anthropic'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                    title={
                      narracao.source === 'anthropic'
                        ? 'O texto foi redigido por IA. Todos os números vêm do cálculo do servidor.'
                        : 'Texto e números gerados pelo servidor, sem IA.'
                    }
                  >
                    {narracao.source === 'anthropic' ? 'texto por IA' : 'sem IA'}
                  </span>
                </div>

                <p className="text-gray-700 leading-relaxed">{narracao.summary}</p>

                {narracao.fallbackReason && (
                  <p className="text-xs text-gray-400 mt-3">
                    {narracao.fallbackReason === 'AI_NOT_CONFIGURED' &&
                      'Nenhuma chave de IA configurada — o resumo foi gerado pelo servidor. O app funciona igual.'}
                    {narracao.fallbackReason === 'AI_FAILED' &&
                      'A IA não respondeu; o servidor redigiu o resumo. Os números são os mesmos.'}
                    {narracao.fallbackReason === 'GUARD_REJECTED' &&
                      'A redação da IA citou um número que não está no cálculo e foi recusada. Este texto é do servidor.'}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t">
                  {/* Todos daqui vêm do relatório determinístico, nunca do texto. */}
                  <div>
                    <div className={`text-2xl font-bold ${corDaTaxa(relatorio!.overallCompletionRate)}`}>
                      {relatorio!.overallCompletionRate.toFixed(0)}%
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Aderência geral</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">{relatorio!.habitCount}</div>
                    <div className="text-xs text-gray-500 mt-1">Hábitos</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {relatorio!.habits.reduce((soma, h) => soma + h.completedInWindow, 0)}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Dias cumpridos</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {relatorio!.habits.reduce((soma, h) => soma + h.scheduledDaysInWindow, 0)}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Dias agendados</div>
                  </div>
                </div>
              </section>
            )}

            {/* ── Propostas ───────────────────────────────────────────────── */}
            {visiveis.length > 0 && (
              <section className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Sugestões ({visiveis.length})
                  </h2>
                  <p className="text-sm text-gray-500">
                    Calculadas a partir dos dias em que você mais falha. Nenhuma é aplicada sem você
                    escolher.
                  </p>
                </div>
                {visiveis.map((proposta) => (
                  <ProposalCard
                    key={proposta.habitId}
                    proposal={proposta}
                    applying={applying === proposta.habitId}
                    onConfirm={() => void confirm(proposta)}
                    onDismiss={() => setRecusadas((atual) => [...atual, proposta.habitId])}
                  />
                ))}
              </section>
            )}

            {/* ── Aderência por hábito ────────────────────────────────────── */}
            <section className="bg-white rounded-xl shadow-sm p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Por hábito</h2>
              <p className="text-sm text-gray-500 mb-6">
                Do que mais escapa para o mais firme. A taxa é sobre dias{' '}
                <strong>agendados</strong>, não sobre dias corridos.
              </p>

              <div className="space-y-5">
                {ordenados.map((h) => (
                  <div key={h.habitId}>
                    <div className="flex items-baseline justify-between gap-4 mb-1.5">
                      <span className="font-medium text-gray-900">{h.title}</span>
                      <span className="text-sm text-gray-500 shrink-0">
                        <strong className={corDaTaxa(h.completionRate)}>
                          {h.completionRate.toFixed(0)}%
                        </strong>{' '}
                        — {h.completedInWindow} de {h.scheduledDaysInWindow} dias
                      </span>
                    </div>

                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${corDaBarra(h.completionRate)}`}
                        style={{ width: `${Math.min(100, h.completionRate)}%` }}
                      />
                    </div>

                    <div className="flex items-center gap-3 flex-wrap mt-2 text-xs text-gray-500">
                      <span>
                        sequência atual <strong className="text-gray-700">{h.currentStreak}</strong>
                      </span>
                      <span>
                        melhor <strong className="text-gray-700">{h.bestStreak}</strong>
                      </span>
                      {h.streakAtRisk && (
                        <span className="text-amber-700 font-medium">sequência em risco hoje</span>
                      )}
                      {h.extraCheckins > 0 && (
                        <span title="Check-ins em dias não agendados. Não entram na conta da aderência.">
                          +{h.extraCheckins} fora do agendamento
                        </span>
                      )}
                      {h.weakestWeekdays.length > 0 && (
                        <span>
                          falha mais na{' '}
                          <strong className="text-gray-700">
                            {NOMES_DE_DIA[h.weakestWeekdays[0]!.weekday]}
                          </strong>{' '}
                          ({h.weakestWeekdays[0]!.missed} de {h.weakestWeekdays[0]!.scheduled})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <p className="text-xs text-gray-400 text-center">
              Janela de {relatorio!.windowDays} dias: {relatorio!.windowStart} a{' '}
              {relatorio!.windowEnd} (UTC). Todos os números são calculados no servidor.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
