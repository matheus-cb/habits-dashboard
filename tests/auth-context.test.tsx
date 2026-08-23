import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { notifyUnauthorized } from '@/lib/api/session';
import { authApi } from '@/lib/api/auth';

function Sonda() {
  const { user, isAuthenticated, loading, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="estado">
        {loading ? 'carregando' : isAuthenticated ? `logado:${user?.email}` : 'anonimo'}
      </span>
      <button onClick={() => void login({ email: 'a@b.c', password: 'x' })}>entrar</button>
      <button onClick={logout}>sair</button>
    </div>
  );
}

function montar() {
  return render(
    <AuthProvider>
      <Sonda />
    </AuthProvider>
  );
}

const USUARIO = { id: 'u1', name: 'Matheus', email: 'a@b.c', createdAt: '2026-01-01' };

describe('INV-21 — a sessão cai quando a API recusa a credencial', () => {
  it('INV-21: sem token, o estado inicial é anônimo e nenhuma requisição é feita', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    montar();

    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonimo'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('INV-21: com token válido, o perfil é carregado e o estado fica autenticado', async () => {
    authApi.saveToken('tok', true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ data: { user: USUARIO } }),
      })
    );

    montar();

    await waitFor(() =>
      expect(screen.getByTestId('estado')).toHaveTextContent('logado:a@b.c')
    );
  });

  it('INV-21: adversário — um 401 vindo de qualquer requisição zera o usuário e apaga o token', async () => {
    // Zerar o usuário É o redirecionamento: o `App` renderiza a LoginPage para
    // qualquer rota quando não há usuário. Duas fontes de verdade para "está
    // logado?" divergiriam.
    authApi.saveToken('tok', true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ data: { user: USUARIO } }),
      })
    );

    montar();
    await waitFor(() =>
      expect(screen.getByTestId('estado')).toHaveTextContent('logado:a@b.c')
    );

    act(() => notifyUnauthorized());

    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonimo'));
    expect(authApi.getToken()).toBeNull();
  });

  it('INV-21: token inválido na carga inicial deixa o estado anônimo e limpa o token', async () => {
    // O caminho mais comum: a pessoa volta depois de sete dias e o JWT expirou.
    authApi.saveToken('expirado', true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 401,
        ok: false,
        json: async () => ({ error: 'Token expired' }),
      })
    );

    montar();

    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonimo'));
    expect(authApi.getToken()).toBeNull();
  });

  it('INV-20/INV-21: sair apaga o token dos dois storages', async () => {
    authApi.saveToken('tok', true);
    sessionStorage.setItem('token', 'sobra');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ data: { user: USUARIO } }),
      })
    );

    montar();
    await waitFor(() =>
      expect(screen.getByTestId('estado')).toHaveTextContent('logado:a@b.c')
    );

    act(() => screen.getByText('sair').click());

    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonimo'));
    expect(localStorage.getItem('token')).toBeNull();
    expect(sessionStorage.getItem('token')).toBeNull();
  });

  it('INV-11: adversário — nenhuma senha é guardada em storage no login', async () => {
    // A senha vai no corpo da requisição e morre ali. Se ela vazasse para o
    // storage, ficaria legível para qualquer script na página.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ data: { accessToken: 'tok', user: USUARIO } }),
      })
    );

    montar();
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonimo'));

    await act(async () => {
      screen.getByText('entrar').click();
    });

    await waitFor(() =>
      expect(screen.getByTestId('estado')).toHaveTextContent('logado:a@b.c')
    );
    const tudo = JSON.stringify({ ...localStorage, ...sessionStorage });
    expect(tudo).not.toContain('password');
    expect(tudo).not.toContain('"x"');
  });
});
