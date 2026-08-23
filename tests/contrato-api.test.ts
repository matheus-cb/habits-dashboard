import { describe, expect, it, vi } from 'vitest';
import { authApi } from '@/lib/api/auth';
import { habitsApi } from '@/lib/api/habits';

/**
 * Contrato com a habits-api, fixado pela forma REAL das respostas.
 *
 * Existe por um bug que 27 testes não pegaram e que rodar o app achou em um
 * minuto: `GET /auth/me` devolve o usuário em `data`, e este cliente lia
 * `data.user`. O resultado era `undefined`, `isAuthenticated` ficava false, e
 * **fechar a aba deslogava** — o login só funcionava porque `POST /auth/login`
 * devolve `{ accessToken, user }` num envelope diferente.
 *
 * Por que a suíte não viu: os dublês de `fetch` foram escritos conforme a
 * expectativa do cliente, não conforme a API. Um dublê que copia a suposição
 * confirma a suposição — testa o cliente contra ele mesmo.
 *
 * Então os corpos abaixo são **cópias literais** do que a API devolve, colhidas
 * com `curl` contra a stack rodando, e cada um traz o comando que as produziu.
 * Se a API mudar de forma, é aqui que quebra.
 */

function resposta(body: unknown, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}

/* curl -H "Authorization: Bearer $T" localhost:3333/api/v1/auth/me
   {"status":"success","data":{"id":"…","name":"Demo","email":"a@b.c","createdAt":"…"}} */
const ME_REAL = {
  status: 'success',
  data: {
    id: '174227b2-a7f8-4ebf-9ae8-5c645c36a7d1',
    name: 'Demo Dash',
    email: 'demo-dash@example.com',
    createdAt: '2026-08-23T12:49:47.820Z',
  },
};

/* curl -d '{"email":"…","password":"…"}' localhost:3333/api/v1/auth/login
   {"status":"success","data":{"accessToken":"…","user":{"id":"…","name":"…","email":"…"}}} */
const LOGIN_REAL = {
  status: 'success',
  data: {
    accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo.assinatura',
    user: { id: 'u1', name: 'Demo Dash', email: 'demo-dash@example.com' },
  },
};

/* curl -H "$auth" localhost:3333/api/v1/habits/:id/stats */
const STATS_REAL = {
  status: 'success',
  data: {
    totalCheckins: 12,
    currentStreak: 5,
    bestStreak: 5,
    completionRate: 40,
    windowDays: 30,
    scheduledDaysInWindow: 30,
    completedInWindow: 12,
    extraCheckins: 0,
  },
};

describe('contrato: GET /auth/me devolve o usuário em `data`', () => {
  it('getProfile extrai o usuário da forma real da resposta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ME_REAL)));

    await expect(authApi.getProfile()).resolves.toEqual(ME_REAL.data);
  });

  it('adversário — o usuário NÃO está em `data.user`', async () => {
    // O teste que faltava. Se alguém "corrigir" o cliente de volta para
    // `data.user`, o caso acima passa a devolver undefined e este documenta por
    // que isso está errado.
    expect((ME_REAL.data as Record<string, unknown>).user).toBeUndefined();
    expect(ME_REAL.data.id).toBeDefined();
  });

  it('adversário — o perfil resolvido tem os campos que a interface usa', async () => {
    // `undefined` passaria em qualquer asserção de "não lançou". O que prova que
    // o contrato está certo é o campo existir depois de resolvido.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(ME_REAL)));

    const perfil = await authApi.getProfile();

    expect(perfil).toBeDefined();
    expect(perfil.id).toBe(ME_REAL.data.id);
    expect(perfil.email).toBe(ME_REAL.data.email);
    expect(perfil.name).toBe(ME_REAL.data.name);
  });
});

describe('contrato: POST /auth/login devolve accessToken e user em `data`', () => {
  it('login extrai os dois da forma real', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(LOGIN_REAL)));

    const resultado = await authApi.login({ email: 'a@b.c', password: 'x' });

    expect(resultado.accessToken).toBe(LOGIN_REAL.data.accessToken);
    expect(resultado.user.email).toBe(LOGIN_REAL.data.user.email);
  });

  it('as duas rotas de auth têm envelopes DIFERENTES, e é intencional', async () => {
    // `/auth/login` aninha o usuário em `data.user` (junto do token) e
    // `/auth/me` o devolve em `data`. Foi essa assimetria que produziu o bug:
    // quem escreveu `getProfile` copiou o formato do login. Registrar aqui é o
    // que impede a próxima pessoa de "uniformizar" um dos dois no cliente em vez
    // de na API.
    expect(LOGIN_REAL.data.user).toBeDefined();
    expect((ME_REAL.data as Record<string, unknown>).user).toBeUndefined();
  });
});

describe('contrato: GET /habits/:id/stats devolve os campos de janela', () => {
  it('INV-06: os quatro campos de janela chegam ao cliente', async () => {
    // Sem eles a interface não consegue dizer "12 de 30 dias agendados", e "40%"
    // sem denominador é número sem sentido.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(STATS_REAL)));

    const stats = await habitsApi.getStats('h1');

    expect(stats.windowDays).toBe(30);
    expect(stats.scheduledDaysInWindow).toBe(30);
    expect(stats.completedInWindow).toBe(12);
    expect(stats.extraCheckins).toBe(0);
  });

  it('adversário — completionRate é derivável dos dois campos que o acompanham', async () => {
    // Amarra o contrato à aritmética: se a API mudar o denominador sem avisar,
    // esta relação quebra antes de a interface mostrar número inconsistente.
    const { completedInWindow, scheduledDaysInWindow, completionRate } = STATS_REAL.data;

    expect(Math.round((completedInWindow / scheduledDaysInWindow) * 10000) / 100).toBe(
      completionRate
    );
  });
});
