import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiClient } from '@/lib/api/client';
import { onUnauthorized } from '@/lib/api/session';
import { authApi } from '@/lib/api/auth';

/** Resposta de `fetch` com corpo JSON. */
function resposta(status: number, body: unknown = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response;
}

function stubFetch(...respostas: Response[]) {
  const fetchMock = vi.fn();
  for (const r of respostas) fetchMock.mockResolvedValueOnce(r);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('INV-20 — o token vive em exatamente um lugar por vez', () => {
  it('INV-20: com "lembrar de mim" o token fica no localStorage e sai do sessionStorage', () => {
    sessionStorage.setItem('token', 'antigo');

    authApi.saveToken('novo', true);

    expect(localStorage.getItem('token')).toBe('novo');
    expect(sessionStorage.getItem('token')).toBeNull();
  });

  it('INV-20: sem "lembrar de mim" o token fica no sessionStorage e sai do localStorage', () => {
    localStorage.setItem('token', 'antigo');

    authApi.saveToken('novo', false);

    expect(sessionStorage.getItem('token')).toBe('novo');
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('INV-20: adversário — dois tokens diferentes nunca coexistem depois de um login', () => {
    // O cenário real: a pessoa marca "lembrar de mim", volta e desmarca. Se o
    // token antigo ficasse no outro storage, `getToken` (que prefere o
    // localStorage) devolveria o token velho e a sessão nova seria ignorada.
    authApi.saveToken('primeiro', true);
    authApi.saveToken('segundo', false);

    const guardados = [localStorage.getItem('token'), sessionStorage.getItem('token')].filter(
      Boolean
    );
    expect(guardados).toEqual(['segundo']);
    expect(authApi.getToken()).toBe('segundo');
  });

  it('INV-20: sair limpa os dois storages', () => {
    localStorage.setItem('token', 'a');
    sessionStorage.setItem('token', 'b');

    authApi.removeToken();

    expect(localStorage.getItem('token')).toBeNull();
    expect(sessionStorage.getItem('token')).toBeNull();
    expect(authApi.getToken()).toBeNull();
  });
});

describe('INV-21 — 401 derruba a sessão', () => {
  it('INV-21: uma resposta 401 dispara o aviso de sessão', async () => {
    const aviso = vi.fn();
    const desinscrever = onUnauthorized(aviso);
    stubFetch(resposta(401, { error: 'Invalid token' }));

    await expect(apiClient('/habits')).rejects.toBeInstanceOf(ApiError);
    expect(aviso).toHaveBeenCalledTimes(1);

    desinscrever();
  });

  it('INV-21: adversário — o aviso acontece mesmo que quem chamou engula o erro', async () => {
    // Este é o caso que importa. Vários `catch` do app engolem o erro para mostrar
    // mensagem na tela. Se o aviso viesse depois do throw, a pessoa continuaria
    // numa tela autenticada com credencial que o servidor já recusou.
    const aviso = vi.fn();
    const desinscrever = onUnauthorized(aviso);
    stubFetch(resposta(401, { error: 'Invalid token' }));

    try {
      await apiClient('/habits');
    } catch {
      // engolido de propósito
    }

    expect(aviso).toHaveBeenCalledTimes(1);
    desinscrever();
  });

  it('INV-21: adversário — 403 NÃO derruba a sessão', async () => {
    // 403 é "esta pessoa não tem acesso a este recurso", não "esta credencial é
    // inválida". Derrubar a sessão nesse caso expulsaria o usuário por tentar
    // abrir um hábito que não é dele.
    const aviso = vi.fn();
    const desinscrever = onUnauthorized(aviso);
    stubFetch(resposta(403, { error: 'Forbidden' }));

    await expect(apiClient('/habits/x')).rejects.toMatchObject({ status: 403 });
    expect(aviso).not.toHaveBeenCalled();

    desinscrever();
  });

  it('INV-21: adversário — 409 e 500 não derrubam a sessão', async () => {
    const aviso = vi.fn();
    const desinscrever = onUnauthorized(aviso);
    stubFetch(resposta(409, { error: 'Conflict' }), resposta(500, { error: 'boom' }));

    await expect(apiClient('/x')).rejects.toMatchObject({ status: 409 });
    await expect(apiClient('/y')).rejects.toMatchObject({ status: 500 });
    expect(aviso).not.toHaveBeenCalled();

    desinscrever();
  });

  it('INV-21: um 401 depois da desinscrição não chama o handler antigo', async () => {
    // Sem a desinscrição, um contexto desmontado continuaria recebendo avisos e
    // chamando `setState` em componente morto.
    const aviso = vi.fn();
    onUnauthorized(aviso)();
    stubFetch(resposta(401, {}));

    await expect(apiClient('/habits')).rejects.toBeInstanceOf(ApiError);
    expect(aviso).not.toHaveBeenCalled();
  });

  it('INV-21: 401 sem handler registrado não vira erro de runtime', async () => {
    // Uma requisição que receba 401 antes de o contexto montar não pode explodir:
    // o `ApiError` já informa quem chamou.
    stubFetch(resposta(401, {}));

    await expect(apiClient('/habits')).rejects.toMatchObject({ status: 401 });
  });
});

describe('cliente HTTP — contrato com a API', () => {
  it('o token é anexado como Bearer em toda requisição', async () => {
    authApi.saveToken('tok-123', true);
    const fetchMock = stubFetch(resposta(200, { data: [] }));

    await apiClient('/habits');

    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok-123');
  });

  it('adversário — sem token, nenhum header Authorization vazio é enviado', async () => {
    // `Authorization: Bearer ` (vazio) faria a API responder 401 em vez de tratar
    // a requisição como anônima.
    const fetchMock = stubFetch(resposta(200, { data: [] }));

    await apiClient('/habits');

    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers).not.toHaveProperty('Authorization');
  });

  it('204 devolve vazio sem tentar ler JSON', async () => {
    // A API responde 204 no delete. Chamar `.json()` num corpo vazio lança
    // SyntaxError, e o delete apareceria como falha depois de ter funcionado.
    const semCorpo = {
      status: 204,
      ok: true,
      json: async () => {
        throw new Error('não deveria ser chamado');
      },
    } as unknown as Response;
    stubFetch(semCorpo);

    await expect(apiClient('/habits/1')).resolves.toBeUndefined();
  });

  it('o erro carrega a mensagem que a API mandou em `error`', async () => {
    stubFetch(resposta(409, { error: 'Check-in already exists for this date' }));

    await expect(apiClient('/x')).rejects.toMatchObject({
      status: 409,
      message: 'Check-in already exists for this date',
    });
  });
});
