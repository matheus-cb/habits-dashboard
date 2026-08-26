import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import ActionCard from '@/components/ActionCard';
import { useAssistantUi } from '@/contexts/AssistantContext';

const SUGESTOES = [
  'Em que dia da semana eu mais falho?',
  'Qual hábito eu mais cumpri no último mês?',
  'Quantos check-ins eu fiz esta semana?',
  'Quais hábitos eu já editei, e o que mudou?',
];

/** Painel global do assistente: lateral no desktop e tela cheia no mobile. */
export default function AssistantDock() {
  const {
    aberto,
    abrir,
    fechar,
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
  } = useAssistantUi();
  const [rascunho, setRascunho] = useState('');
  const [decidindo, setDecidindo] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (aberto) fim.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aberto, linhas, pensando]);

  useEffect(() => {
    if (!aberto) return;
    const fecharComEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') fechar();
    };
    window.addEventListener('keydown', fecharComEscape);
    return () => window.removeEventListener('keydown', fecharComEscape);
  }, [aberto, fechar]);

  const indisponivel = (status !== null && !status.disponivel) || falhaDeStatus !== null;
  const podeEnviar = rascunho.trim().length > 0 && !pensando && !indisponivel;

  async function submeter(event: FormEvent) {
    event.preventDefault();
    if (!podeEnviar) return;
    const mensagem = rascunho.trim();
    setRascunho('');
    await enviar(mensagem);
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={abrir}
        className="fixed right-0 top-1/2 z-40 -translate-y-1/2 rounded-l-xl bg-purple-600 px-3 py-4 text-sm font-medium text-white shadow-lg transition-colors hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2"
        aria-label="Abrir assistente"
      >
        <span aria-hidden="true">✦</span>
        <span className="ml-2 hidden sm:inline">Assistente</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-gray-950/30 xl:hidden"
        aria-label="Fechar assistente"
        onClick={fechar}
      />

      <aside
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-gray-200 bg-gray-50 shadow-2xl sm:w-[420px]"
        aria-labelledby="assistant-title"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 text-purple-700"
            aria-hidden="true"
          >
            ✦
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="assistant-title" className="font-semibold text-gray-900">
              Assistente
            </h2>
            <p className="truncate text-xs text-gray-500">
              {conversaAtual ? 'Conversa ativa' : 'Nova conversa'}
            </p>
          </div>
          {status?.disponivel && (
            <span
              className="text-xs text-gray-400"
              title={`${status.orcamento.gastoHoje} de ${status.orcamento.teto} tokens de saída hoje. O teto volta à meia-noite UTC.`}
            >
              {Math.round((status.orcamento.gastoHoje / status.orcamento.teto) * 100)}%
            </span>
          )}
          <button
            type="button"
            onClick={novaConversa}
            className="rounded-lg px-2 py-1 text-xs font-medium text-purple-700 hover:bg-purple-50"
          >
            Nova
          </button>
          <button
            type="button"
            onClick={fechar}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label="Fechar assistente"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5">
          {indisponivel && (
            <div className="rounded-xl bg-white p-5 shadow-sm">
              <h3 className="mb-2 font-semibold text-gray-900">
                {falhaDeStatus
                  ? 'Não consegui falar com o servidor'
                  : 'O assistente não está configurado'}
              </h3>
              <p className="mb-3 text-sm text-gray-600">{falhaDeStatus ?? status?.motivo}</p>
              <p className="text-sm text-gray-500">
                Todo o resto do app continua funcionando, inclusive a tela de{' '}
                <Link to="/insights" onClick={fechar} className="text-purple-600 hover:text-purple-700">
                  insights
                </Link>
                .
              </p>
            </div>
          )}

          {erro && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {erro}
            </div>
          )}

          {linhas.length === 0 && !indisponivel && (
            <div className="rounded-xl bg-white p-5 shadow-sm">
              <p className="mb-1 text-gray-700">Pergunte qualquer coisa sobre os seus hábitos.</p>
              <p className="mb-4 text-sm text-gray-500">
                Eu consulto os dados antes de responder. Para alterar algo, você decide primeiro.
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGESTOES.map((sugestao) => (
                  <button
                    type="button"
                    key={sugestao}
                    onClick={() => setRascunho(sugestao)}
                    className="rounded-full border border-gray-200 px-3 py-1.5 text-left text-sm text-gray-600 hover:border-purple-300 hover:text-purple-700"
                  >
                    {sugestao}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {linhas.map((linha, index) => {
              if (linha.tipo === 'mensagem') {
                const daPessoa = linha.dados.papel === 'user';
                return (
                  <div key={`${linha.dados.id}-${index}`} className={daPessoa ? 'flex justify-end' : ''}>
                    <div
                      className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-4 py-3 text-sm ${
                        daPessoa
                          ? 'bg-purple-600 text-white'
                          : 'border border-gray-100 bg-white text-gray-800 shadow-sm'
                      }`}
                    >
                      {linha.dados.texto}
                    </div>
                  </div>
                );
              }

              if (linha.tipo === 'atividade') {
                return (
                  <div key={index} className="flex items-center gap-2 pl-1 text-xs text-gray-500">
                    <span className="text-purple-400" aria-hidden="true">⌕</span>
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
                  key={index}
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                >
                  {linha.texto}
                </div>
              );
            })}

            {pensando && (
              <div className="flex items-center gap-2 pl-1 text-sm text-gray-500">
                <span className="animate-pulse">●</span>
                <span>pensando…</span>
                <button type="button" onClick={cancelar} className="text-xs text-gray-400 hover:text-gray-600">
                  parar
                </button>
              </div>
            )}
            <div ref={fim} />
          </div>
        </div>

        <div className="shrink-0 border-t border-gray-200 bg-white">
          {conversas.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto px-4 pt-3">
              <span className="shrink-0 text-xs text-gray-400">antes:</span>
              {conversas.slice(0, 6).map((conversa) => (
                <button
                  type="button"
                  key={conversa.id}
                  onClick={() => void abrirConversa(conversa.id)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-xs ${
                    conversa.id === conversaAtual
                      ? 'border-purple-300 bg-purple-50 text-purple-700'
                      : 'border-gray-200 text-gray-500 hover:border-gray-300'
                  }`}
                  title={new Date(conversa.updatedAt).toLocaleString('pt-BR')}
                >
                  {conversa.title.slice(0, 32)}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submeter} className="flex items-end gap-2 p-4">
            <textarea
              value={rascunho}
              onChange={(event) => setRascunho(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void submeter(event);
                }
              }}
              rows={2}
              maxLength={4000}
              disabled={indisponivel}
              placeholder={indisponivel ? 'Assistente indisponível' : 'Pergunte ou peça algo…'}
              className="min-h-[48px] flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:bg-gray-100"
            />
            <button
              type="submit"
              disabled={!podeEnviar}
              className="h-12 rounded-xl bg-purple-600 px-4 text-sm font-medium text-white hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Enviar
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
