import { apiClient } from './client';
import type { AuthResponse, LoginCredentials, RegisterCredentials, User } from '@/types';

export const authApi = {
  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    const response = await apiClient<{ data: AuthResponse }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    return response.data;
  },

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await apiClient<{ data: AuthResponse }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    return response.data;
  },

  async getProfile(): Promise<User> {
    // `GET /auth/me` devolve o usuário em `data`, NÃO em `data.user`. A versão
    // anterior lia `data.user`, que é `undefined`, então `loadUser` gravava
    // undefined e `isAuthenticated` ficava false: **fechar a aba deslogava**, e
    // o login só funcionava porque `POST /auth/login` devolve `{accessToken, user}`.
    //
    // Nenhum teste pegou porque o dublê de `fetch` foi escrito conforme a
    // expectativa deste arquivo, e não conforme a resposta da API. O contrato
    // agora está fixado por `tests/contrato-api.test.ts`, que usa a forma real.
    const response = await apiClient<{ data: User }>('/auth/me');
    return response.data;
  },

  saveToken(token: string, remember = true) {
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem('token', token);
    (remember ? sessionStorage : localStorage).removeItem('token');
  },

  removeToken() {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
  },

  getToken(): string | null {
    return localStorage.getItem('token') ?? sessionStorage.getItem('token');
  },
};
