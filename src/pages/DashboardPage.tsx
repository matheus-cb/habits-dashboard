import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAssistantUi } from '@/contexts/AssistantContext';
import { useHabits } from '@/hooks/useHabits';
import HabitCard from '@/components/HabitCard';
import HabitFormModal from '@/components/HabitFormModal';
import HabitHistoryModal from '@/components/HabitHistoryModal';
import type { Habit } from '@/types';

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const { abrir: abrirAssistente } = useAssistantUi();
  const { habits, loading, loadHabits, createHabit, updateHabit, deleteHabit, checkin } = useHabits();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  // Guarda o ID, e não o objeto. Guardar o objeto era um RETRATO: depois de
  // restaurar uma versão, `loadHabits` atualizava a lista e o modal continuava
  // exibindo o título antigo no cabeçalho — a tela mostrando um estado que o
  // servidor já não tinha, que é o defeito que `useInsights` evita recarregando.
  const [historyHabitId, setHistoryHabitId] = useState<string | null>(null);
  const historyHabit = habits.find((h) => h.id === historyHabitId) ?? null;
  const [doneTodayMap, setDoneTodayMap] = useState<Record<string, boolean>>({});
  const [currentStreakMap, setCurrentStreakMap] = useState<Record<string, number>>({});
  const [completionRateMap, setCompletionRateMap] = useState<Record<string, number>>({});

  const handleDoneTodayChange = useCallback((habitId: string, done: boolean) => {
    setDoneTodayMap(prev => ({ ...prev, [habitId]: done }));
  }, []);

  const handleStatsLoaded = useCallback((
    habitId: string,
    stats: { bestStreak: number; currentStreak: number; completionRate: number }
  ) => {
    setCurrentStreakMap(prev => ({ ...prev, [habitId]: stats.currentStreak }));
    setCompletionRateMap(prev => ({ ...prev, [habitId]: stats.completionRate }));
  }, []);

  const totalHabits = habits?.length ?? 0;
  const doneTodayCount = Object.values(doneTodayMap).filter(Boolean).length;
  const maxCurrentStreak = Math.max(0, ...Object.values(currentStreakMap));
  const avgCompletionRate = totalHabits > 0
    ? Object.values(completionRateMap).reduce((sum, r) => sum + r, 0) / totalHabits
    : 0;

  async function handleCreateHabit(data: { title: string; description?: string }) {
    await createHabit(data);
  }

  async function handleUpdateHabit(id: string, data: { title: string; description?: string }) {
    await updateHabit(id, data);
    setEditingHabit(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Carregando hábitos...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Meus Hábitos</h1>
              <p className="text-sm text-gray-600 mt-1">
                Olá, {user?.name || 'Usuário'}! 👋
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/calendar"
                className="text-gray-600 hover:text-purple-700 text-sm font-medium px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors"
              >
                Calendário
              </Link>
              <Link
                to="/analytics"
                className="text-gray-600 hover:text-purple-700 text-sm font-medium px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors"
              >
                Análises 📊
              </Link>
              <Link
                to="/insights"
                className="text-gray-600 hover:text-purple-700 text-sm font-medium px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors"
              >
                Insights ✨
              </Link>
              <button
                type="button"
                onClick={abrirAssistente}
                className="text-gray-600 hover:text-purple-700 text-sm font-medium px-4 py-2 rounded-lg hover:bg-purple-50 transition-colors"
              >
                Assistente 💬
              </button>
              <button
                onClick={logout}
                className="text-gray-600 hover:text-gray-900 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-100"
              >
                Sair
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="text-3xl font-bold text-purple-600">{totalHabits}</div>
            <div className="text-sm text-gray-600 mt-1">Hábitos Ativos</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="text-3xl font-bold text-green-600">{doneTodayCount}</div>
            <div className="text-xs text-gray-500 font-medium mt-0.5">
              {totalHabits > 0 ? `${doneTodayCount}/${totalHabits} hábitos` : ''}
            </div>
            <div className="text-sm text-gray-600 mt-1">Concluídos Hoje</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="text-3xl font-bold text-orange-600">🔥 {maxCurrentStreak}</div>
            <div className="text-sm text-gray-600 mt-1">Maior Streak Ativo</div>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-6">
            <div className="text-3xl font-bold text-blue-600">{avgCompletionRate.toFixed(0)}%</div>
            <div className="text-sm text-gray-600 mt-1">Taxa Geral (30d)</div>
          </div>
        </div>

        {/* Create Button */}
        <div className="mb-6">
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-purple-600 hover:bg-purple-700 text-white font-medium px-6 py-3 rounded-lg transition-colors flex items-center gap-2"
          >
            <span className="text-xl">+</span>
            Criar Novo Hábito
          </button>
        </div>

        {/* Habits Grid */}
        {!habits || habits.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow-sm">
            <p className="text-gray-500 mb-4">Você ainda não tem hábitos</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="text-purple-600 hover:text-purple-700 font-medium"
            >
              Crie seu primeiro hábito
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
            {habits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                onCheckin={() => checkin(habit.id)}
                onDelete={() => deleteHabit(habit.id)}
                onEdit={() => setEditingHabit(habit)}
                onHistory={() => setHistoryHabitId(habit.id)}
                onDoneTodayChange={(done) => handleDoneTodayChange(habit.id, done)}
                onStatsLoaded={(stats) => handleStatsLoaded(habit.id, stats)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Create Habit Modal */}
      {showCreateModal && (
        <HabitFormModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateHabit}
        />
      )}

      {/* Edit Habit Modal */}
      {editingHabit && (
        <HabitFormModal
          onClose={() => setEditingHabit(null)}
          onCreate={handleCreateHabit}
          onUpdate={handleUpdateHabit}
          initialData={editingHabit}
        />
      )}

      {/* Histórico de edições. Recarrega a lista ao restaurar, porque a versão
          restaurada muda o hábito que o card mostra. */}
      {historyHabit && (
        <HabitHistoryModal
          habit={historyHabit}
          onClose={() => setHistoryHabitId(null)}
          onRestored={() => void loadHabits()}
        />
      )}
    </div>
  );
}
