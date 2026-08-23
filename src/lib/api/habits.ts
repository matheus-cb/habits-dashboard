import { apiClient } from './client';
import type { Habit, Checkin, HabitStats, HabitRevision } from '@/types';

export const habitsApi = {
  async list(): Promise<Habit[]> {
    const response = await apiClient<{ data: Habit[] }>('/habits');
    return response.data;
  },

  async create(data: { title: string; description?: string }): Promise<Habit> {
    const response = await apiClient<{ data: Habit }>('/habits', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return response.data;
  },

  async get(id: string): Promise<Habit> {
    const response = await apiClient<{ data: Habit }>(`/habits/${id}`);
    return response.data;
  },

  async update(id: string, data: { title?: string; description?: string; scheduledDays?: number[] }): Promise<Habit> {
    const response = await apiClient<{ data: Habit }>(`/habits/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return response.data;
  },

  /**
   * O histórico de edições, da mais recente para a mais antiga.
   *
   * A ordem vem do servidor e é a informação — a coluna que a produz não sai na
   * resposta de propósito, para não existir um segundo lugar que decide a
   * sequência. Não reordene aqui nem na tela.
   */
  async getRevisions(id: string): Promise<HabitRevision[]> {
    const response = await apiClient<{ data: HabitRevision[] }>(`/habits/${id}/revisions`);
    return response.data;
  },

  /** Volta o hábito a uma versão anterior. Isto TAMBÉM grava revisão. */
  async restoreRevision(id: string, revisionId: string): Promise<Habit> {
    const response = await apiClient<{ data: Habit }>(
      `/habits/${id}/revisions/${revisionId}/restore`,
      { method: 'POST' }
    );
    return response.data;
  },

  async delete(id: string): Promise<void> {
    await apiClient(`/habits/${id}`, { method: 'DELETE' });
  },

  async checkin(habitId: string, date?: string): Promise<Checkin> {
    const response = await apiClient<{ data: Checkin }>(`/habits/${habitId}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ date }),
    });
    return response.data;
  },

  async getCheckins(habitId: string): Promise<Checkin[]> {
    const response = await apiClient<{ data: Checkin[] }>(`/habits/${habitId}/checkins`);
    return response.data;
  },

  async getStats(habitId: string): Promise<HabitStats> {
    const response = await apiClient<{ data: HabitStats }>(`/habits/${habitId}/stats`);
    return response.data;
  },

  async checkinByDate(habitId: string, date: string): Promise<Checkin> {
    const response = await apiClient<{ data: Checkin }>(`/habits/${habitId}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ date }),
    });
    return response.data;
  },

  async deleteCheckin(habitId: string, checkinId: string): Promise<void> {
    await apiClient(`/habits/${habitId}/checkins/${checkinId}`, { method: 'DELETE' });
  },
};
