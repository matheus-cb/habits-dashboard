import { useEffect, useState } from 'react';
import { habitsApi } from '@/lib/api/habits';
import type { Habit, HabitRevision } from '@/types';

const NOMES_DE_DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

function descreverDias(dias: number[]): string {
  // Vazio significa TODO DIA (INV-07), e não nenhum. A leitura literal seria
  // coerente e errada com o domínio.
  return dias.length === 0 ? 'todo dia' : dias.map((d) => NOMES_DE_DIA[d]).join(', ');
}

/**
 * O histórico de edições de um hábito, e o botão que volta a uma versão.
 *
 * Existe porque o objetivo da API promete registro "exato e recuperável", e até
 * agora recuperável só era alcançável por terminal: a rota existia e a interface
 * que faz as edições não mostrava que elas eram reversíveis. Uma garantia que a
 * pessoa não vê não muda a decisão dela — que é o mesmo argumento da tela de
 * insights.
 *
 * Duas coisas que ele diz e que não são óbvias:
 *
 * - **cada item é uma versão que DEIXOU de ser a corrente.** O estado atual não
 *   aparece na lista, porque ele não está em `habit_revisions` — está no hábito.
 *   Mostrá-lo aqui duplicaria a fonte de verdade.
 * - **restaurar também grava versão.** É o que faz disso recuperação em vez de
 *   outra sobrescrita, e é o que permite voltar duas vezes. A tela diz isso antes
 *   de a pessoa clicar, não depois.
 */
export default function HabitHistoryModal({
  habit,
  onClose,
  onRestored,
}: {
  habit: Habit;
  onClose: () => void;
  onRestored: () => void;
}) {
  const [revisoes, setRevisoes] = useState<HabitRevision[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [restaurando, setRestaurando] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    habitsApi
      .getRevisions(habit.id)
      .then((dados) => {
        if (ativo) setRevisoes(dados);
      })
      .catch((e: unknown) => {
        if (ativo) setErro(e instanceof Error ? e.message : 'Não foi possível carregar o histórico');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [habit.id]);

  async function restaurar(revisao: HabitRevision) {
    setRestaurando(revisao.id);
    setErro(null);
    try {
      await habitsApi.restoreRevision(habit.id, revisao.id);
      // Recarrega a lista antes de avisar o pai: restaurar GRAVA uma versão nova,
      // e a lista sem ela mostraria um histórico com um evento faltando.
      setRevisoes(await habitsApi.getRevisions(habit.id));
      onRestored();
    } catch (e: unknown) {
      setErro(e instanceof Error ? `Não foi restaurado: ${e.message}` : 'Não foi restaurado.');
    } finally {
      setRestaurando(null);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col">
        <div className="p-6 border-b">
          <h2 className="text-lg font-semibold text-gray-900">Histórico de edições</h2>
          <p className="text-sm text-gray-500 mt-1">
            {habit.title} — agora em <strong>{descreverDias(habit.scheduledDays)}</strong>
          </p>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {erro && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm text-red-700">
              {erro}
            </div>
          )}

          {carregando ? (
            <p className="text-sm text-gray-500">Carregando…</p>
          ) : revisoes.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-gray-600 mb-1">Este hábito nunca foi editado.</p>
              <p className="text-sm text-gray-500">
                A partir da primeira edição, a versão anterior fica guardada aqui e você pode voltar
                a ela.
              </p>
            </div>
          ) : (
            <ol className="space-y-3">
              {revisoes.map((revisao, i) => (
                <li key={revisao.id} className="border rounded-lg p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 break-words">{revisao.title}</p>
                      {revisao.description && (
                        <p className="text-sm text-gray-600 mt-0.5 break-words">
                          {revisao.description}
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        {descreverDias(revisao.scheduledDays)}
                      </p>
                    </div>
                    {/* INV-28 na tela: quem editou. `assistant` significa que a
                        alteração veio pelo MCP, e a pessoa tem direito de saber
                        qual das duas mudanças no histórico foi dela. */}
                    <span
                      className={`shrink-0 text-xs px-2 py-1 rounded-full font-medium ${
                        revisao.changedVia === 'assistant'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                      title={
                        revisao.changedVia === 'assistant'
                          ? 'Esta versão foi substituída por uma edição do assistente.'
                          : 'Esta versão foi substituída por uma edição sua.'
                      }
                    >
                      {revisao.changedVia === 'assistant' ? 'pelo assistente' : 'por você'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 mt-3">
                    <span className="text-xs text-gray-400">
                      {i === 0 ? 'versão anterior à última edição · ' : ''}
                      substituída em{' '}
                      {new Date(revisao.replacedAt).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <button
                      onClick={() => void restaurar(revisao)}
                      disabled={restaurando !== null}
                      className="shrink-0 px-3 py-1.5 border border-purple-300 text-purple-700 rounded-lg text-sm font-medium hover:bg-purple-50 disabled:opacity-50"
                    >
                      {restaurando === revisao.id ? 'Voltando…' : 'Voltar a esta'}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="p-6 border-t flex items-center justify-between gap-4">
          {/* Dito ANTES do clique, não depois: é o que torna a ação segura de
              tentar, e é a diferença entre desfazer e sobrescrever outra vez. */}
          <p className="text-xs text-gray-500">
            Voltar a uma versão guarda a atual — dá para vir e voltar.
          </p>
          <button
            onClick={onClose}
            className="shrink-0 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
