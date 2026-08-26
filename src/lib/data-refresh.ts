type Listener = () => void;

const listeners = new Set<Listener>();

/**
 * Invalidação mínima entre o painel global e a rota atualmente montada.
 *
 * Não carrega dados nem conhece páginas. Só anuncia que uma escrita confirmada
 * pelo assistente terminou; o hook visível relê sua própria fonte de verdade.
 */
export const dataRefresh = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  invalidate(): void {
    for (const listener of listeners) listener();
  },
};
