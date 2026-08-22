/**
 * Canal de sessão entre a camada de rede e a de autenticação — INV-21.
 *
 * O `apiClient` precisa derrubar a sessão em 401, mas não pode importar o
 * `AuthContext`: seria dependência circular (o contexto importa a API) e
 * arrastaria React para dentro do módulo de rede, tornando-o impossível de
 * testar sem árvore de componentes.
 *
 * Então o contexto se registra aqui na montagem e a rede só avisa. O mobile
 * resolve o mesmo problema com `await import('@/store/auth.store')`, que ali
 * funciona porque o Zustand não tem Provider; aqui a store é o próprio contexto.
 */
type UnauthorizedHandler = () => void;

let handler: UnauthorizedHandler | null = null;

/** Registra quem derruba a sessão. Devolve a função de desinscrição. */
export function onUnauthorized(callback: UnauthorizedHandler): () => void {
  handler = callback;
  return () => {
    if (handler === callback) handler = null;
  };
}

/**
 * Avisa que o servidor recusou a credencial.
 *
 * Sem handler registrado não faz nada — e não lança. Uma requisição que receba
 * 401 antes de o contexto montar não pode virar erro de runtime; o `ApiError`
 * que vem depois já informa quem chamou.
 */
export function notifyUnauthorized(): void {
  handler?.();
}
