import type { RescheduleProposal } from '@/types';

const NOMES_DE_DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/**
 * Uma proposta de reagendamento, e o botão que a aplica.
 *
 * ## A regra que este componente não pode quebrar
 *
 * A proposta é **sugestão, não autorização** (INV-19). Nada muda até um
 * `POST .../confirm` com o token assinado, e o servidor revalida dono, hábito e
 * dias lá. Então:
 *
 * - nenhuma renderização aplica otimisticamente o `proposedScheduledDays`;
 * - o botão de aplicar diz o que vai acontecer, com os dias nomeados, em vez de
 *   "Aplicar sugestão" — quem confirma tem de poder ler o que consente;
 * - recusar é uma ação de igual peso visual, e não um `x` discreto. Uma interface
 *   em que aceitar é fácil e recusar é escondido não está pedindo decisão, está
 *   coletando confirmação.
 *
 * ## `rationaleSource` fica visível
 *
 * INV-15 chegando à tela. O texto pode ter sido redigido pelo modelo ou pelo
 * gerador determinístico, e a pessoa precisa saber qual — os NÚMEROS são sempre
 * do servidor (INV-13), e é exatamente essa distinção que o rótulo comunica.
 * Esconder a origem convida a supor a errada, nas duas direções.
 */
export default function ProposalCard({
  proposal,
  applying,
  onConfirm,
  onDismiss,
}: {
  proposal: RescheduleProposal;
  applying: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const diasAtuais = proposal.currentScheduledDays.map((d) => NOMES_DE_DIA[d]).join(', ');
  const diasPropostos = proposal.proposedScheduledDays.map((d) => NOMES_DE_DIA[d]).join(', ');
  const removidos = proposal.removed.map((r) => NOMES_DE_DIA[r.weekday]);
  const adicionados = proposal.added.map((a) => NOMES_DE_DIA[a.weekday]);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-amber-200 p-6">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h3 className="font-semibold text-gray-900">{proposal.title}</h3>
          <p className="text-xs text-gray-500 mt-0.5">Sugestão de reagendamento</p>
        </div>
        <span
          className={`shrink-0 text-xs px-2 py-1 rounded-full font-medium ${
            proposal.rationaleSource === 'anthropic'
              ? 'bg-purple-100 text-purple-700'
              : 'bg-gray-100 text-gray-600'
          }`}
          title={
            proposal.rationaleSource === 'anthropic'
              ? 'Texto redigido por IA. Os números vêm do cálculo do servidor.'
              : 'Texto e números gerados pelo servidor, sem IA.'
          }
        >
          {proposal.rationaleSource === 'anthropic' ? 'texto por IA' : 'sem IA'}
        </span>
      </div>

      <p className="text-sm text-gray-700 leading-relaxed mb-4">{proposal.rationale}</p>

      <div className="bg-gray-50 rounded-lg p-3 mb-4 text-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-gray-500">Hoje:</span>
          <span className="font-medium text-gray-900">{diasAtuais || 'todo dia'}</span>
          <span className="text-gray-400">→</span>
          <span className="text-gray-500">Proposto:</span>
          <span className="font-medium text-amber-700">{diasPropostos}</span>
        </div>
        {/* As DUAS direções. A primeira versão explicava só as remoções, e contra
            a conta real do usuário a proposta era de ADIÇÃO — o card mostrava a
            seta e omitia o porquê. Verificar a tela com dados de verdade foi o que
            mostrou isso; com dados fabricados eu teria escolhido o caso que eu
            já tinha implementado. */}
        {removidos.length > 0 && (
          <p className="text-xs text-gray-500 mt-2">
            Sai {removidos.length === 1 ? 'a' : 'as'} {removidos.join(', ')} — é onde a falha se
            concentra.
          </p>
        )}
        {adicionados.length > 0 && (
          <p className="text-xs text-gray-500 mt-2">
            Entra {adicionados.length === 1 ? 'a' : 'as'} {adicionados.join(', ')} — você já
            registra nesses dias sem eles estarem combinados.
          </p>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* O rótulo nomeia o efeito. "Aplicar sugestão" não diz o que muda. */}
        <button
          onClick={onConfirm}
          disabled={applying}
          className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {applying ? 'Aplicando…' : `Passar para ${diasPropostos}`}
        </button>
        {/* Mesmo peso visual do aceitar: decisão, não confirmação. */}
        <button
          onClick={onDismiss}
          disabled={applying}
          className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Manter como está
        </button>
      </div>

      <p className="text-xs text-gray-400 mt-3">
        Nada muda até você escolher. A sugestão expira em{' '}
        {new Date(proposal.expiresAt).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })}
        .
      </p>
    </div>
  );
}
