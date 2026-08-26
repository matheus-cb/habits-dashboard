import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useAssistant } from '@/hooks/useAssistant';
import { assistantSession } from '@/lib/assistant-session';
import { dataRefresh } from '@/lib/data-refresh';
import type { AssistantAction } from '@/types';

const api = vi.hoisted(() => ({
  status: vi.fn(),
  conversas: vi.fn(),
  conversa: vi.fn(),
  enviar: vi.fn(),
  decidir: vi.fn(),
  retomar: vi.fn(),
}));

vi.mock('@/lib/api/assistant', () => ({ assistantApi: api }));

const STATUS = {
  disponivel: true,
  motivo: null,
  orcamento: { gastoHoje: 0, teto: 1000, restante: 1000, excedido: false },
};

const ACAO: AssistantAction = {
  id: 'acao-a',
  metodo: 'PUT',
  path: '/api/v1/habits/h1',
  corpo: { title: 'Correr cedo' },
  resumo: 'Renomeia o hábito.',
  status: 'pending',
  expiresAt: '2026-08-26T15:00:00.000Z',
};

describe('INV-43 — restauração da conversa ativa', () => {
  beforeEach(() => {
    api.status.mockResolvedValue(STATUS);
    api.conversas.mockResolvedValue([]);
    api.conversa.mockReset();
  });

  it('INV-43: um F5 relê do servidor a conversa lembrada para o usuário', async () => {
    assistantSession.save('usuario-a', 'conversa-a');
    api.conversa.mockResolvedValue({
      id: 'conversa-a',
      title: 'Minha semana',
      mensagens: [
        { id: 'm1', papel: 'user', texto: 'Como foi minha semana?' },
        { id: 'm2', papel: 'assistant', texto: 'Você fez 8 check-ins.' },
      ],
      acoes: [],
    });

    const { result } = renderHook(() => useAssistant('usuario-a'));

    await waitFor(() => expect(result.current.conversaAtual).toBe('conversa-a'));
    expect(api.conversa).toHaveBeenCalledWith('conversa-a');
    expect(result.current.linhas).toHaveLength(2);
  });

  it('INV-43: adversário — a chave de outro usuário não dispara leitura de histórico', async () => {
    assistantSession.save('usuario-a', 'conversa-privada-a');

    const { result } = renderHook(() => useAssistant('usuario-b'));

    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(result.current.conversaAtual).toBeNull();
    expect(api.conversa).not.toHaveBeenCalled();
  });

  it('INV-43: Nova conversa apaga o ID persistido e esvazia a sessão ativa', async () => {
    assistantSession.save('usuario-a', 'conversa-a');
    api.conversa.mockResolvedValue({
      id: 'conversa-a',
      title: 'Ativa',
      mensagens: [{ id: 'm1', papel: 'user', texto: 'oi' }],
      acoes: [],
    });
    const { result } = renderHook(() => useAssistant('usuario-a'));
    await waitFor(() => expect(result.current.conversaAtual).toBe('conversa-a'));

    act(() => result.current.novaConversa());

    expect(result.current.conversaAtual).toBeNull();
    expect(result.current.linhas).toEqual([]);
    expect(assistantSession.load('usuario-a')).toBeNull();
  });
});

describe('INV-44 — escrita confirmada invalida a rota que continuou montada', () => {
  beforeEach(() => {
    api.status.mockResolvedValue(STATUS);
    api.conversas.mockResolvedValue([]);
    api.decidir.mockReset();
    api.retomar.mockResolvedValue(undefined);
  });

  it('INV-44: aprovação concluída avisa a tela para reler seus dados', async () => {
    const invalidada = vi.fn();
    const unsubscribe = dataRefresh.subscribe(invalidada);
    api.decidir.mockResolvedValue({ conversationId: 'conversa-a', status: 'approved' });
    const { result } = renderHook(() => useAssistant('usuario-a'));

    await act(async () => result.current.decidir(ACAO, true));

    expect(invalidada).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it('INV-44: adversário — recusar ou falhar não anuncia uma escrita inexistente', async () => {
    const invalidada = vi.fn();
    const unsubscribe = dataRefresh.subscribe(invalidada);
    api.decidir.mockResolvedValue({ conversationId: 'conversa-a', status: 'rejected' });
    const { result } = renderHook(() => useAssistant('usuario-a'));

    await act(async () => result.current.decidir(ACAO, false));

    expect(invalidada).not.toHaveBeenCalled();
    unsubscribe();
  });
});
