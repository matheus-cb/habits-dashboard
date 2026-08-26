import { useCallback, useState, useEffect } from 'react';
import { habitsApi } from '@/lib/api/habits';
import { ApiError } from '@/lib/api/client';
import { dataRefresh } from '@/lib/data-refresh';
import type { Habit, HabitStats } from '@/types';
import { mensagemDeErro } from '@/lib/errors';

export function useHabits() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHabits = useCallback(async () => {
    try {
      setLoading(true);
      const data = await habitsApi.list();
      setHabits(data);
    } catch (err: unknown) {
      setError(mensagemDeErro(err, 'Erro ao carregar hábitos'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHabits();
    return dataRefresh.subscribe(() => void loadHabits());
  }, [loadHabits]);

  async function createHabit(data: { title: string; description?: string }) {
    try {
      const newHabit = await habitsApi.create(data);
      setHabits([...habits, newHabit]);
      return newHabit;
    } catch (err: unknown) {
      setError(mensagemDeErro(err, 'Erro ao criar hábito'));
      throw err;
    }
  }

  async function updateHabit(id: string, data: { title: string; description?: string }) {
    try {
      const updated = await habitsApi.update(id, data);
      setHabits(habits.map(h => h.id === id ? updated : h));
      return updated;
    } catch (err: unknown) {
      setError(mensagemDeErro(err, 'Erro ao atualizar hábito'));
      throw err;
    }
  }

  async function deleteHabit(id: string) {
    try {
      await habitsApi.delete(id);
      setHabits(habits.filter(h => h.id !== id));
    } catch (err: unknown) {
      setError(mensagemDeErro(err, 'Erro ao deletar hábito'));
      throw err;
    }
  }

  async function checkin(habitId: string) {
    try {
      await habitsApi.checkin(habitId);
      await loadHabits(); // Reload to update stats
    } catch (err: unknown) {
      // INV-22: 409 significa que o check-in de hoje já existe. É o resultado que
      // a pessoa queria — mostrar erro por isso é punir um duplo clique. O mobile
      // já tratava assim; o dashboard não, e a mesma ação dava mensagem de erro
      // em um cliente e sucesso no outro.
      if (err instanceof ApiError && err.status === 409) {
        await loadHabits();
        return;
      }
      setError(mensagemDeErro(err, 'Erro ao fazer check-in'));
      throw err;
    }
  }

  return {
    habits,
    loading,
    error,
    loadHabits,
    createHabit,
    updateHabit,
    deleteHabit,
    checkin,
  };
}

export function useHabitStats(habitId: string | null) {
  const [stats, setStats] = useState<HabitStats | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (habitId) {
      loadStats();
    }
    return dataRefresh.subscribe(() => void loadStats());
  }, [habitId]);

  async function loadStats() {
    if (!habitId) return;
    try {
      setLoading(true);
      const data = await habitsApi.getStats(habitId);
      setStats(data);
    } catch (err) {
      console.error('Erro ao carregar estatísticas', err);
    } finally {
      setLoading(false);
    }
  }

  return { stats, loading, reload: loadStats };
}
