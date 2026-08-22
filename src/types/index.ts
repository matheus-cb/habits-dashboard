export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  description?: string;
  userId: string;
  scheduledDays: number[];
  createdAt: string;
  updatedAt: string;
}

export interface Checkin {
  id: string;
  habitId: string;
  date: string;
  createdAt: string;
}

export interface HabitStats {
  totalCheckins: number;
  currentStreak: number;
  bestStreak: number;
  /** Percentual de dias AGENDADOS cumpridos na janela — não de dias corridos. */
  completionRate: number;

  // Campos que a API passou a devolver junto com a correção da aderência. São
  // aditivos e existem para que a interface não precise recalcular o
  // denominador: "70%" sem saber sobre quantos dias é um número sem sentido.
  /** Tamanho real da janela avaliada. Nunca começa antes da criação do hábito. */
  windowDays: number;
  /** Denominador de `completionRate`. */
  scheduledDaysInWindow: number;
  /** Numerador de `completionRate`. */
  completedInWindow: number;
  /** Check-ins em dias não agendados. Não entram na conta. */
  extraCheckins: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}
