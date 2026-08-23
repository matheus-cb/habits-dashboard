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

/**
 * A camada de insights da API. Os tipos abaixo são cópias da forma REAL das
 * respostas, colhidas com `curl` contra a stack rodando — não da minha
 * expectativa sobre elas.
 *
 * Escrevo isso porque este repositório já pagou por escrever o contrário: o
 * `getProfile` lia `data.user` porque quem o escreveu copiou o formato do login,
 * 27 testes não pegaram, e fechar a aba deslogava. Os dublês tinham copiado a
 * suposição do cliente em vez da resposta do servidor.
 */

/** Um dia da semana em que o hábito falha mais do que cumpre. */
export interface WeakestWeekday {
  /** 0 = domingo. Mesma convenção de `Date.getUTCDay`. */
  weekday: number;
  scheduled: number;
  missed: number;
}

export interface HabitAdherence {
  habitId: string;
  title: string;
  scheduledDays: number[];
  scheduledDaysInWindow: number;
  completedInWindow: number;
  extraCheckins: number;
  completionRate: number;
  currentStreak: number;
  bestStreak: number;
  weakestWeekdays: WeakestWeekday[];
  extrasByWeekday: WeakestWeekday[];
  streakAtRisk: boolean;
}

export interface AdherenceReport {
  windowDays: number;
  /** `YYYY-MM-DD`, em UTC. */
  windowStart: string;
  windowEnd: string;
  habitCount: number;
  overallCompletionRate: number;
  habits: HabitAdherence[];
  /** Ausentes quando não há hábito com dia agendado na janela. */
  strongest?: HabitAdherence;
  weakest?: HabitAdherence;
}

/**
 * O texto redigido, e a declaração de QUEM o redigiu.
 *
 * `source` não é metadado decorativo: é INV-15 chegando à interface. Sem
 * `ANTHROPIC_API_KEY` a API continua íntegra e devolve um resumo determinístico,
 * e a tela precisa dizer isso — um texto sobre os próprios hábitos que não
 * declara a origem convida a pessoa a supor a origem errada, nas duas direções.
 */
export interface AdherenceNarration {
  summary: string;
  source: 'anthropic' | 'deterministic';
  /** Presente só quando o modelo não redigiu. */
  fallbackReason?: 'AI_NOT_CONFIGURED' | 'AI_FAILED' | 'GUARD_REJECTED';
}

export interface AdherenceInsights {
  report: AdherenceReport;
  narration: AdherenceNarration;
}

/**
 * Uma proposta de reagendamento. `token` é a assinatura HMAC do servidor.
 *
 * A propriedade que a interface NÃO pode quebrar: a proposta é sugestão, não
 * autorização (INV-19). Nada muda até um `POST .../confirm` com este token, e o
 * servidor revalida dono, hábito e dias no confirm — então a tela nunca deve
 * aplicar otimisticamente nem confirmar sem ato explícito da pessoa.
 */
export interface RescheduleProposal {
  habitId: string;
  title: string;
  currentScheduledDays: number[];
  proposedScheduledDays: number[];
  removed: WeakestWeekday[];
  added: WeakestWeekday[];
  rationale: string;
  rationaleSource: 'anthropic' | 'deterministic';
  /** ISO. Passado isso, o confirm responde 400 — o token caduca em 10 minutos. */
  expiresAt: string;
  token: string;
}

export interface RescheduleResult {
  habitId: string;
  title: string;
  scheduledDays: number[];
}

/** Uma versão que DEIXOU de ser a corrente. O estado atual não aparece aqui. */
export interface HabitRevision {
  id: string;
  habitId: string;
  title: string;
  description: string | null;
  scheduledDays: number[];
  /** Quando esta versão parou de ser a corrente. */
  replacedAt: string;
  changedVia: 'user' | 'assistant';
}

/* ── O assistente conversacional ──────────────────────────────────────────── */

export interface AssistantStatus {
  disponivel: boolean;
  /** Por que está indisponível. `null` quando está. */
  motivo: string | null;
  orcamento: { gastoHoje: number; teto: number; restante: number; excedido: boolean };
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistantAction {
  id: string;
  metodo: string;
  path: string;
  corpo: unknown;
  /** O que isto muda, em português. É o texto que a pessoa lê para decidir. */
  resumo: string;
  status: 'pending' | 'approved' | 'rejected' | 'failed' | 'expired';
  expiresAt: string;
}

export interface AssistantMessage {
  id: string;
  papel: 'user' | 'assistant' | 'ferramenta';
  texto: string;
  ferramentas?: { nome: string; motivo: string }[];
}

export interface ConversationDetail {
  id: string;
  title: string;
  mensagens: AssistantMessage[];
  acoes: AssistantAction[];
}

/**
 * Os eventos do stream.
 *
 * `acao` é o que muda o desenho: quando ele chega, o assistente **parou** e nada
 * foi escrito. O `fim` que o segue tem `motivo: 'aguardando_aprovacao'`.
 */
export type AssistantEvent =
  | { tipo: 'inicio'; conversationId: string }
  | { tipo: 'texto'; delta: string }
  | { tipo: 'ferramenta'; nome: string; resumo: string }
  | { tipo: 'resultado'; nome: string; linhas?: number; erro?: string }
  | { tipo: 'acao'; acao: AssistantAction }
  | { tipo: 'fim'; motivo: 'completo' | 'aguardando_aprovacao' | 'teto_de_voltas' }
  | { tipo: 'erro'; mensagem: string };
