import { notifyUnauthorized } from './session';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3333/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly data?: unknown;

  // Campos declarados e atribuídos no corpo, não como parâmetros de construtor:
  // `erasableSyntaxOnly` no tsconfig proíbe parameter properties, porque elas
  // são a única sintaxe de TypeScript que emite código em vez de só tipar.
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function apiClient<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const token = localStorage.getItem('token') ?? sessionStorage.getItem('token');

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options?.headers,
    },
  });

  // Respostas 204 (No Content) não têm body - retorna vazio
  if (response.status === 204) {
    return undefined as T;
  }

  const data: unknown = await response.json();

  if (!response.ok) {
    // INV-21: token inválido ou expirado derruba a sessão. O aviso vem ANTES do
    // throw: se viesse depois, um `catch` de quem chamou poderia engolir o erro e
    // a pessoa seguiria numa tela autenticada com credencial que o servidor já
    // recusou — vendo erro em toda ação até recarregar a página.
    if (response.status === 401) {
      notifyUnauthorized();
    }

    // API retorna { error: "..." } ou { message: "..." }
    const corpo = (data ?? {}) as { error?: string; message?: string };
    const message = corpo.error || corpo.message || 'Erro na requisição';
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}
