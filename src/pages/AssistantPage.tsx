import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAssistant } from '@/hooks/useAssistant';
import ActionCard from '@/components/ActionCard';

const SUGESTOES = [
  'Em que dia da semana eu mais falho?',
  'Qual hábito eu mais cumpri no último mês?',
  'Quantos check-ins eu fiz esta semana?',
  'Quais hábitos eu já editei, e o que mudou?',
];

/**
 * O chat do assistente.
 *
 * ## O que esta tela garante visualmente
 *
 * - **A atividade fica visível.** "Consultando: quais hábitos estão ativos" durante
 *   a espera mostra que o assistente foi LER os dados em vez de responder de
 *   memória. É a propriedade central do projeto, exibida em vez de prometida.
 * - **Escrita para num cartão.** Ver `ActionCard`.
 * - **O consumo do dia aparece.** Não é enfeite: o teto é real e recusa a mensagem
 *   quando estoura. Descobrir isso ao ser recusado é pior que ver o número subindo.
 *
 * ## Sem chave, a tela explica em vez de quebrar
 *
 * `GET /assistant/status` devolve `disponivel: false` com o motivo, e o painel
 * mostra o que fazer. Um chat que aceita mensagem e falha em todas seria pior.
 */
export default function AssistantPage() {
  const { logout } = useAuth();
  const {
    status,
    falhaDeStatus,
    conversas,
    conversaAtual,
    linhas,
    pensando,
    erro,
    enviar,
    decidir,
    novaConversa,
    abrirConversa,
    cancelar,
  } = useAssistant();
  const [rascunho, setRascunho] = useState('');
  const [decidindo, setDecidindo] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: 'smooth' });
  }, [linhas, pensando]);

  // Três estados, não dois: disponível, indisponível por motivo declarado, e
  // "não sei" — porque não consegui perguntar. O terceiro também bloqueia o
  // envio: deixar digitar sem saber é convidar a falha no envio.
  const indisponivel = (status !== null && !status.disponivel) || falhaDeStatus !== null;
  const podeEnviar = rascunho.trim().length > 0 && !pensando && !indisponivel;

  async function submeter(e: React.FormEvent) {
    e.preventDefault();
    if (!podeEnviar) return;
    const mensagem = rascunho.trim();
    setRascunho('');
    await enviar(mensagem);
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b shrink-0">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="text-purple-600 hover:text-purple-700 font-medium shrink-0">
              ← Hábitos
            </Link>
            <h1 className="text-xl font-bold text-gray-900 truncate">Assistente</h1>
          </div>
          <div className="flex items-center gap-3 text-sm shrink-0">
            {status?.disponivel && (
              <span
                className="text-xs text-gray-400"
                title={`${status.orcamento.gastoHoje} de ${status.orcamento.teto} tokens de saída hoje. O teto volta à meia-noite UTC.`}
              >
                {Math.round((status.orcamento.gastoHoje / status.orcamento.teto) * 100)}% do dia
              </span>
            )}
            <button onClick={novaConversa} className="text-purple-600 hover:text-purple-700">
              Nova
            </button>
            <button onClick={logout} className="text-gray-500 hover:text-gray-700">
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 flex flex-col gap-4">
        {indisponivel && (
          <div className="bg-white rounded-xl shadow-sm p-6">
            <h2 className="font-semibold text-gray-900 mb-2">
              {falhaDeStatus ? 'Não consegui falar com o servidor' : 'O assistente não está configurado'}
            </h2>
            <p className="text-sm text-gray-600 mb-3">{falhaDeStatus ?? status?.motivo}</p>
            <p className="text-sm text-gray-500">
              Todo o resto do app funciona sem isso — hábitos, check-ins, análises e a tela de{' '}
              <Link to="/insights" className="text-purple-600 hover:text-purple-700">
                insights
              </Link>
              .
            </p>
          </div>
        )}

        {erro && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            {erro}
          </div>
        )}

        {linhas.length === 0 && !indisponivel && (
          <div className="bg-white rounded-xl shadow-sm p-6">
            <p className="text-gray-700 mb-1">Pergunte qualquer coisa sobre os seus hábitos.</p>
            <p className="text-sm text-gray-500 mb-4">
              Eu consulto os dados antes de responder, e quando eu quiser{' '}
              <strong>alterar</strong> algo você decide primeiro.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGESTOES.map((sugestao) => (
                <button
                  key={sugestao}
                  onClick={() => setRascunho(sugestao)}
                  className="text-sm px-3 py-1.5 border border-gray-200 rounded-full text-gray-600 hover:border-purple-300 hover:text-purple-700"
                >
                  {sugestao}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 space-y-4">
          {linhas.map((linha, i) => {
            if (linha.tipo === 'mensagem') {
              const daPessoa = linha.dados.papel === 'user';
              return (
                <div key={`${linha.dados.id}-${i}`} className={daPessoa ? 'flex justify-end' : ''}>
                  <div
                    className={`rounded-xl px-4 py-3 max-w-[85%] whitespace-pre-wrap ${
                      daPessoa
                        ? 'bg-purple-600 text-white'
                        : 'bg-white shadow-sm text-gray-800 border border-gray-100'
                    }`}
                  >
                    {linha.dados.texto}
                  </div>
                </div>
              );
            }

            if (linha.tipo === 'atividade') {
              return (
                <div key={i} className="flex items-center gap-2 text-xs text-gray-500 pl-1">
                  <span className="text-purple-400" aria-hidden>
                    ⌕
                  </span>
                  <span>{linha.texto}</span>
                  {linha.resultado && <span className="text-gray-400">· {linha.resultado}</span>}
                </div>
              );
            }

            if (linha.tipo === 'acao') {
              return (
                <ActionCard
                  key={linha.dados.id}
                  acao={linha.dados}
                  decidindo={decidindo === linha.dados.id}
                  onDecidir={async (aprovar) => {
                    setDecidindo(linha.dados.id);
                    try {
                      await decidir(linha.dados, aprovar);
                    } finally {
                      setDecidindo(null);
                    }
                  }}
                />
              );
            }

            return (
              <div
                key={i}
                className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800"
              >
                {linha.texto}
              </div>
            );
          })}

          {pensando && (
            <div className="flex items-center gap-2 text-sm text-gray-500 pl-1">
              <span className="animate-pulse">●</span>
              <span>pensando…</span>
              <button onClick={cancelar} className="text-xs text-gray-400 hover:text-gray-600">
                parar
              </button>
            </div>
          )}

          <div ref={fim} />
        </div>
      </main>

      <div className="sticky bottom-0 bg-gray-50 border-t">
        <form onSubmit={submeter} className="max-w-4xl mx-auto px-4 py-4 flex items-end gap-3">
          <textarea
            value={rascunho}
            onChange={(e) => setRascunho(e.target.value)}
            onKeyDown={(e) => {
              // Enter envia, Shift+Enter quebra linha. O contrário obrigaria a
              // pessoa a caçar o botão para cada pergunta.
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submeter(e);
              }
            }}
            rows={1}
            maxLength={4000}
            disabled={indisponivel}
            placeholder={indisponivel ? 'Assistente indisponível' : 'Pergunte ou peça algo…'}
            className="flex-1 resize-none rounded-xl border border-gray-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={!podeEnviar}
            className="px-5 py-3 bg-purple-600 text-white rounded-xl text-sm font-medium hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Enviar
          </button>
        </form>

        {conversas.length > 0 && (
          <div className="max-w-4xl mx-auto px-4 pb-3 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs text-gray-400 shrink-0">antes:</span>
            {conversas.slice(0, 6).map((conversa) => (
              <button
                key={conversa.id}
                onClick={() => void abrirConversa(conversa.id)}
                className={`shrink-0 text-xs px-2.5 py-1 rounded-full border ${
                  conversa.id === conversaAtual
                    ? 'border-purple-300 text-purple-700 bg-purple-50'
                    : 'border-gray-200 text-gray-500 hover:border-gray-300'
                }`}
                title={new Date(conversa.updatedAt).toLocaleString('pt-BR')}
              >
                {conversa.title.slice(0, 32)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
