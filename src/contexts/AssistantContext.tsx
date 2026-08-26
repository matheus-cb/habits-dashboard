import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { useAssistant } from '@/hooks/useAssistant';
import type { EstadoDoAssistente } from '@/hooks/useAssistant';

interface AssistantContextValue extends EstadoDoAssistente {
  aberto: boolean;
  abrir: () => void;
  fechar: () => void;
  alternar: () => void;
}

const AssistantContext = createContext<AssistantContextValue | undefined>(undefined);

/**
 * Mantém o assistente acima das rotas autenticadas.
 *
 * Trocar de Calendário para Insights substitui somente o conteúdo da rota; este
 * provider e o hook continuam montados, então conversa, stream e painel não
 * recomeçam. O ID ativo também é espelhado por usuário no sessionStorage pelo
 * hook, para sobreviver ao F5 sem copiar mensagens ou ações para o navegador.
 */
export function AssistantProvider({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const assistant = useAssistant(ownerId);
  const [aberto, setAberto] = useState(false);

  const abrir = useCallback(() => setAberto(true), []);
  const fechar = useCallback(() => setAberto(false), []);
  const alternar = useCallback(() => setAberto((atual) => !atual), []);

  return (
    <AssistantContext.Provider value={{ ...assistant, aberto, abrir, fechar, alternar }}>
      {children}
    </AssistantContext.Provider>
  );
}

// O hook fica junto do Provider para manter o contrato do contexto em um lugar.
// eslint-disable-next-line react-refresh/only-export-components
export function useAssistantUi(): AssistantContextValue {
  const context = useContext(AssistantContext);
  if (!context) throw new Error('useAssistantUi must be used within an AssistantProvider');
  return context;
}
