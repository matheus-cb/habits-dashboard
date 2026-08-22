import { describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderHook, waitFor } from '@testing-library/react';
import { useHabits } from '@/hooks/useHabits';

const HABITO = {
  id: 'h1',
  title: 'Correr',
  userId: 'u1',
  scheduledDays: [1, 3, 5],
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
};

/**
 * Dublê de `fetch` roteado por URL e método.
 *
 * Um `mockResolvedValueOnce` em fila quebraria assim que a ordem das chamadas
 * mudasse — e `checkin` recarrega a lista, então a ordem muda.
 */
function stubApi(
  rotas: { match: (url: string, init?: RequestInit) => boolean; status: number; body?: unknown }[]
) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const rota = rotas.find((r) => r.match(String(url), init));
    if (!rota) throw new Error(`rota não prevista no teste: ${init?.method ?? 'GET'} ${url}`);
    return {
      status: rota.status,
      ok: rota.status >= 200 && rota.status < 300,
      json: async () => rota.body ?? {},
    } as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const listaOk = {
  match: (url: string, init?: RequestInit) =>
    url.endsWith('/habits') && (init?.method ?? 'GET') === 'GET',
  status: 200,
  body: { data: [HABITO] },
};

describe('INV-22 — 409 no check-in é duplicata, não erro para o usuário', () => {
  it('INV-22: check-in bem-sucedido não deixa erro no estado', async () => {
    stubApi([
      listaOk,
      { match: (url) => url.includes('/checkin'), status: 201, body: { data: { id: 'c1' } } },
    ]);

    const { result } = renderHook(() => useHabits());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.checkin('h1');
    });

    expect(result.current.error).toBeNull();
  });

  it('INV-22: adversário — 409 não vira mensagem de erro e não lança para quem chamou', async () => {
    // O cenário real é um duplo clique no botão de check-in. O primeiro cria, o
    // segundo recebe 409. Antes, o dashboard mostrava "Check-in already exists
    // for this date" em inglês, para uma ação que deu certo — e o mobile, com o
    // mesmo backend, tratava em silêncio.
    stubApi([
      listaOk,
      {
        match: (url) => url.includes('/checkin'),
        status: 409,
        body: { error: 'Check-in already exists for this date' },
      },
    ]);

    const { result } = renderHook(() => useHabits());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.checkin('h1')).resolves.toBeUndefined();
    });

    expect(result.current.error).toBeNull();
  });

  it('INV-22: adversário — 409 ainda recarrega a lista, para a tela refletir o estado real', async () => {
    // Tratar em silêncio sem recarregar deixaria o botão sem marcar "feito". O
    // silêncio é sobre a mensagem de erro, não sobre a atualização da tela.
    const fetchMock = stubApi([
      listaOk,
      { match: (url) => url.includes('/checkin'), status: 409, body: { error: 'Conflict' } },
    ]);

    const { result } = renderHook(() => useHabits());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const listagensAntes = fetchMock.mock.calls.filter(([url, init]) =>
      String(url).endsWith('/habits') && (init as RequestInit | undefined)?.method !== 'POST'
    ).length;

    await act(async () => {
      await result.current.checkin('h1');
    });

    const listagensDepois = fetchMock.mock.calls.filter(([url, init]) =>
      String(url).endsWith('/habits') && (init as RequestInit | undefined)?.method !== 'POST'
    ).length;
    expect(listagensDepois).toBe(listagensAntes + 1);
  });

  it('INV-22: adversário — 500 no check-in continua sendo erro e lança', async () => {
    // Tratar qualquer falha em silêncio esconderia indisponibilidade da API atrás
    // de "check-in feito", e a pessoa acreditaria ter registrado algo que não foi.
    stubApi([
      listaOk,
      { match: (url) => url.includes('/checkin'), status: 500, body: { error: 'boom' } },
    ]);

    const { result } = renderHook(() => useHabits());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.checkin('h1')).rejects.toMatchObject({ status: 500 });
    });

    expect(result.current.error).toBe('boom');
  });

  it('INV-22: adversário — 404 no check-in continua sendo erro', async () => {
    stubApi([
      listaOk,
      { match: (url) => url.includes('/checkin'), status: 404, body: { error: 'Habit not found' } },
    ]);

    const { result } = renderHook(() => useHabits());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.checkin('h1')).rejects.toMatchObject({ status: 404 });
    });

    expect(result.current.error).toBe('Habit not found');
  });
});

describe('carregamento de hábitos', () => {
  it('a lista carregada aparece no estado', async () => {
    stubApi([listaOk]);

    const { result } = renderHook(() => useHabits());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.habits).toEqual([HABITO]);
    expect(result.current.error).toBeNull();
  });

  it('adversário — falha ao listar deixa a lista vazia e o erro visível, sem quebrar', async () => {
    stubApi([
      {
        match: (url, init) => url.endsWith('/habits') && (init?.method ?? 'GET') === 'GET',
        status: 500,
        body: { error: 'indisponível' },
      },
    ]);

    const { result } = renderHook(() => useHabits());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.habits).toEqual([]);
    expect(result.current.error).toBe('indisponível');
  });
});
