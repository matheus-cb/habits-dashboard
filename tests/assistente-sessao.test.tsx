import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { AssistantProvider, useAssistantUi } from '@/contexts/AssistantContext';
import { assistantSession } from '@/lib/assistant-session';

vi.mock('@/hooks/useAssistant', () => ({
  useAssistant: () => ({
    status: null,
    falhaDeStatus: null,
    conversas: [],
    conversaAtual: 'conversa-ativa',
    linhas: [],
    pensando: false,
    erro: null,
    enviar: vi.fn(),
    decidir: vi.fn(),
    novaConversa: vi.fn(),
    abrirConversa: vi.fn(),
    cancelar: vi.fn(),
  }),
}));

function SondaDeNavegacao() {
  const { aberto, abrir } = useAssistantUi();
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div>
      <span data-testid="painel">{aberto ? 'aberto' : 'fechado'}</span>
      <span data-testid="rota">{location.pathname}</span>
      <button onClick={abrir}>abrir</button>
      <button onClick={() => navigate('/calendar')}>navegar</button>
    </div>
  );
}

describe('INV-43 — a sessão do assistente pertence ao usuário e fica acima das rotas', () => {
  it('INV-43: o painel continua aberto quando só a rota de conteúdo muda', () => {
    render(
      <MemoryRouter>
        <AssistantProvider ownerId="usuario-a">
          <SondaDeNavegacao />
        </AssistantProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(screen.getByText('navegar'));

    expect(screen.getByTestId('rota')).toHaveTextContent('/calendar');
    expect(screen.getByTestId('painel')).toHaveTextContent('aberto');
  });

  it('INV-43: o ID ativo sobrevive a uma nova montagem na mesma aba', () => {
    assistantSession.save('usuario-a', 'conversa-a');

    expect(assistantSession.load('usuario-a')).toBe('conversa-a');
  });

  it('INV-43: adversário — um usuário nunca recebe o ID ativo de outro', () => {
    assistantSession.save('usuario-a', 'conversa-privada-a');

    expect(assistantSession.load('usuario-b')).toBeNull();
    expect(assistantSession.load('usuario-a')).toBe('conversa-privada-a');
  });

  it('INV-43: iniciar uma conversa nova remove a restauração anterior', () => {
    assistantSession.save('usuario-a', 'conversa-antiga');
    assistantSession.clear('usuario-a');

    expect(assistantSession.load('usuario-a')).toBeNull();
  });
});
