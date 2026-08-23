import { apiClient } from './client';
import type { AdherenceInsights, RescheduleProposal, RescheduleResult } from '@/types';

/**
 * A camada de insights.
 *
 * Todas as respostas vêm no envelope `{ status, data }` — conferido com `curl`
 * contra a stack, não suposto. `GET /insights/adherence` devolve
 * `{ report, narration }` dentro de `data`, e as propostas devolvem um array
 * direto em `data`.
 */
export const insightsApi = {
  async getAdherence(): Promise<AdherenceInsights> {
    const response = await apiClient<{ data: AdherenceInsights }>('/insights/adherence');
    return response.data;
  },

  async getProposals(): Promise<RescheduleProposal[]> {
    const response = await apiClient<{ data: RescheduleProposal[] }>(
      '/insights/reschedule-proposals'
    );
    return response.data;
  },

  /**
   * Aplica uma proposta. O `token` é a única entrada, de propósito.
   *
   * A tela NÃO manda `habitId` nem os dias: se mandasse, existiria um caminho em
   * que o que se aplica é o que o cliente diz, e não o que o servidor assinou —
   * e a assinatura deixaria de ser autorização para ser decoração. É INV-18 e
   * INV-19 valendo do lado do cliente também.
   */
  async confirmProposal(token: string): Promise<RescheduleResult> {
    const response = await apiClient<{ data: RescheduleResult }>(
      '/insights/reschedule-proposals/confirm',
      { method: 'POST', body: JSON.stringify({ token }) }
    );
    return response.data;
  },
};
