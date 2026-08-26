import { useCallback, useEffect, useState } from 'react';
import { insightsApi } from '@/lib/api/insights';
import { dataRefresh } from '@/lib/data-refresh';
import type { AdherenceInsights, RescheduleProposal } from '@/types';

export interface InsightsData {
  insights: AdherenceInsights | null;
  proposals: RescheduleProposal[];
  loading: boolean;
  error: string | null;
  /** `habitId` da proposta sendo aplicada, ou `null`. */
  applying: string | null;
  refresh: () => Promise<void>;
  confirm: (proposal: RescheduleProposal) => Promise<void>;
}

/**
 * A camada de insights, do lado da interface.
 *
 * ## O relatório e as propostas são carregados JUNTOS, e não em cascata
 *
 * As duas chamadas são independentes no servidor, e encadeá-las dobraria o tempo
 * até a primeira coisa aparecer na tela sem nenhum ganho.
 *
 * ## `confirm` recarrega tudo, e isso é deliberado
 *
 * A tentação é aplicar otimisticamente: mudar `scheduledDays` na memória e
 * remover a proposta da lista. Não faço, e o motivo é INV-19 — a proposta é
 * sugestão, não autorização, e o servidor **revalida** dono, hábito e dias no
 * confirm. Ele pode recusar (proposta caduca, agendamento mudou por outro
 * caminho), e nesse caso a tela otimista mostraria um estado que não existe no
 * banco.
 *
 * Recarregar também é o que faz as propostas restantes refletirem o novo
 * agendamento: aplicar uma muda a aderência, e as outras propostas foram
 * calculadas contra o estado anterior.
 */
export function useInsights(): InsightsData {
  const [insights, setInsights] = useState<AdherenceInsights | null>(null);
  const [proposals, setProposals] = useState<RescheduleProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [dadosDeAderencia, dadosDePropostas] = await Promise.all([
        insightsApi.getAdherence(),
        insightsApi.getProposals(),
      ]);

      setInsights(dadosDeAderencia);
      setProposals(dadosDePropostas);
    } catch (erro) {
      setError(erro instanceof Error ? erro.message : 'Não foi possível carregar os insights');
    } finally {
      setLoading(false);
    }
  }, []);

  const confirm = useCallback(
    async (proposal: RescheduleProposal) => {
      setApplying(proposal.habitId);
      setError(null);
      try {
        await insightsApi.confirmProposal(proposal.token);
        await refresh();
      } catch (erro) {
        // O erro fica na tela e a proposta PERMANECE na lista. Removê-la aqui
        // esconderia a recusa: a pessoa veria a sugestão desaparecer e suporia
        // que foi aplicada.
        setError(
          erro instanceof Error
            ? `A sugestão não foi aplicada: ${erro.message}`
            : 'A sugestão não foi aplicada.'
        );
      } finally {
        setApplying(null);
      }
    },
    [refresh]
  );

  useEffect(() => {
    void refresh();
    return dataRefresh.subscribe(() => void refresh());
  }, [refresh]);

  return { insights, proposals, loading, error, applying, refresh, confirm };
}
