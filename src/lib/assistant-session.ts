const STORAGE_PREFIX = 'habits.assistant.active-conversation';

function key(ownerId: string): string {
  return `${STORAGE_PREFIX}:${ownerId}`;
}

/**
 * Guarda somente o ID da conversa ativa.
 *
 * O conteúdo e as ações continuam no servidor, que já aplica o isolamento por
 * usuário. O sessionStorage serve apenas como ponte entre uma navegação/F5 e a
 * leitura desse histórico — e termina junto com a aba.
 */
export const assistantSession = {
  load(ownerId: string): string | null {
    try {
      const conversationId = sessionStorage.getItem(key(ownerId))?.trim();
      return conversationId || null;
    } catch {
      return null;
    }
  },

  save(ownerId: string, conversationId: string): void {
    try {
      sessionStorage.setItem(key(ownerId), conversationId);
    } catch {
      // Storage bloqueado não impede o chat; ele segue persistente em memória.
    }
  },

  clear(ownerId: string): void {
    try {
      sessionStorage.removeItem(key(ownerId));
    } catch {
      // Mesma degradação segura de save/load.
    }
  },
};
