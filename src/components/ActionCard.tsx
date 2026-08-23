import { useEffect, useState } from 'react';
import type { AssistantAction } from '@/types';

/**
 * O cartão de uma ação que o assistente propôs.
 *
 * É a fronteira do projeto em forma de componente: até alguém clicar em
 * **Aprovar**, nada aconteceu no banco. O assistente parou aqui.
 *
 * Três decisões que não são estéticas:
 *
 * - **O resumo é o texto grande, não a chamada HTTP.** Quem decide precisa ler o
 *   efeito. `PUT /habits/x` com um corpo JSON não é uma decisão informada, é um
 *   pedido de confiança.
 * - **A chamada aparece, em letra pequena.** Esconder por completo seria pedir fé;
 *   mostrar em destaque afogaria o resumo. Fica disponível para quem quiser
 *   conferir.
 * - **Recusar tem o mesmo peso visual de aprovar.** Interface em que aceitar é
 *   fácil e recusar é um `x` discreto não pede decisão, coleta confirmação.
 */
export default function ActionCard({
  acao,
  decidindo,
  onDecidir,
}: {
  acao: AssistantAction;
  decidindo: boolean;
  onDecidir: (aprovar: boolean) => void;
}) {
  const pendente = acao.status === 'pending';

  /**
   * A expiração é observada por um timer, não calculada no render.
   *
   * Duas razões, e as duas importam. A primeira é a regra: `Date.now()` no corpo do
   * componente é impuro e o lint recusa — o resultado muda entre renders que
   * deveriam ser idênticos.
   *
   * A segunda é comportamento, e é a que ganha. Calculado no render, o cartão só
   * descobriria a expiração num render acidental: a pessoa deixaria a aba aberta
   * meia hora e o botão continuaria clicável, para receber um erro do servidor.
   * Com o timer, o cartão se desabilita sozinho — e o servidor deixa de ser o
   * único lugar que sabe do prazo.
   */
  const [expirada, setExpirada] = useState(false);

  useEffect(() => {
    const limite = new Date(acao.expiresAt).getTime();
    const conferir = () => setExpirada(Date.now() >= limite);

    conferir();
    // 15s é fino o bastante para a transição não parecer travada e grosso o
    // bastante para não custar nada.
    const timer = setInterval(conferir, 15_000);
    return () => clearInterval(timer);
  }, [acao.expiresAt]);

  const rotulo: Record<AssistantAction['status'], string> = {
    pending: '',
    approved: 'Aplicado',
    rejected: 'Recusado por você',
    failed: 'Falhou ao aplicar',
    expired: 'Expirou',
  };

  return (
    <div
      className={`rounded-xl border p-4 ${
        pendente && !expirada ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-gray-50'
      }`}
    >
      <div className="flex items-start gap-2 mb-2">
        <span className="text-amber-600 shrink-0" aria-hidden>
          ⚡
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900">{acao.resumo}</p>
          {/* A chamada de verdade, disponível e discreta. */}
          <p className="text-xs text-gray-400 mt-1 font-mono break-all">
            {acao.metodo} {acao.path}
            {acao.corpo ? ` · ${JSON.stringify(acao.corpo)}` : ''}
          </p>
        </div>
      </div>

      {pendente && !expirada ? (
        <>
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={() => onDecidir(true)}
              disabled={decidindo}
              className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50"
            >
              {decidindo ? 'Aplicando…' : 'Aprovar'}
            </button>
            <button
              onClick={() => onDecidir(false)}
              disabled={decidindo}
              className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-white disabled:opacity-50"
            >
              Recusar
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Nada foi alterado ainda. Vale até{' '}
            {new Date(acao.expiresAt).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })}
            .
          </p>
        </>
      ) : (
        <p
          className={`text-xs mt-2 font-medium ${
            acao.status === 'failed' ? 'text-red-600' : 'text-gray-500'
          }`}
        >
          {expirada && pendente ? 'Expirou — peça de novo ao assistente.' : rotulo[acao.status]}
        </p>
      )}
    </div>
  );
}
