import type { ExerciseMetadata } from "./metadata";
import type { Anamnesis } from "@/components/onboarding";
// Modelos locais da Fase 1 (IndexedDB). Sem dados pessoais obrigatórios.
export type LoadUnit = "kg" | "lb";
export type RoutineStatus = "active" | "draft" | "archived";

export const MUSCLES = ["peito", "costas", "trapezio", "lombar", "ombros", "biceps", "triceps", "antebracos", "abdomen", "obliquos", "gluteos", "quadriceps", "posteriores", "adutores", "abdutores", "panturrilhas", "cardio"] as const;
export type Muscle = (typeof MUSCLES)[number];
export const MUSCLE_LABEL: Record<Muscle, string> = {
  peito: "Peito", costas: "Costas", trapezio: "Trapézio", lombar: "Lombar", ombros: "Ombros", biceps: "Bíceps", triceps: "Tríceps",
  antebracos: "Antebraços", abdomen: "Abdômen", obliquos: "Oblíquos", gluteos: "Glúteos", quadriceps: "Quadríceps",
  posteriores: "Posteriores", adutores: "Adutores", abdutores: "Abdutores", panturrilhas: "Panturrilhas", cardio: "Cardio",
};

export const EQUIPMENT = ["peso-corporal", "halteres", "barra", "maquina", "polia", "elastico", "kettlebell"] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  "peso-corporal": "Peso corporal", halteres: "Halteres", barra: "Barra", maquina: "Máquina", polia: "Polia", elastico: "Elástico", kettlebell: "Kettlebell",
};

export interface Exercise {
  id: string;
  name: string;
  muscleGroups: Muscle[];
  equipment: Equipment;
  instructions: string[];
  caution: string;
  imageUrl?: string;
  isFavorite: boolean;
  /** Metadados controlados (somente lib-* nesta etapa; ex-* podem não ter). */
  metadata?: ExerciseMetadata;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  order: number;
  targetSets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
  note?: string;
}

export interface RoutineSession {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  /** Dias da semana definidos pelo personal (0 = segunda … 6 = domingo). Vazio = segue a sequência A, B, C. */
  weekdays?: number[];
  /** Padrão para novos exercícios deste treino (séries, repetições, descanso entre séries). */
  defaults?: ExerciseDefaults;
  /** Descanso ao terminar um exercício, antes de começar o próximo (segundos). */
  restBetweenExercises?: number;
}

export interface ExerciseDefaults {
  targetSets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
}

export interface Routine {
  id: string;
  name: string;
  status: RoutineStatus;
  order: number;
  createdAt: string;
  updatedAt: string;
  sessions: RoutineSession[];
  /** Aluno a quem o personal atribuiu o treino (LOCAL_STUDENT_ID = quem usa este aparelho). */
  studentId?: string;
}

/** Aluno cadastrado pelo personal. Na fase sem servidor, tudo fica neste aparelho. */
export interface Student {
  id: string;
  name: string;
  goal?: string;
  phone?: string;
  /** E-mail para o convite de acesso ao app. */
  email?: string;
  /** Quando o personal enviou o convite (ISO). */
  invitedAt?: string;
  /** Respostas do questionário inicial (feito uma vez, no cadastro). Compõem o perfil do aluno. */
  anamnesis?: Anamnesis;
  notes?: string;
  createdAt: string;
}

export const LOCAL_STUDENT_ID = "local";
/** Nome automático do treino montado para um aluno: "Treino de Ana". */
export const planNameFor = (studentName: string) => `Treino de ${studentName.trim().split(/\s+/)[0] || "aluno"}`;
/** Validação simples de e-mail (o envio de verdade fica para a fase com servidor). */
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Opções de descanso (entre séries e entre exercícios) oferecidas ao personal. */
export const REST_OPTIONS = [30, 60, 90, 120] as const;
/** Padrão de um exercício novo quando o personal ainda não definiu outro. */
export const EXERCISE_DEFAULTS: ExerciseDefaults = { targetSets: 3, repMin: 8, repMax: 12, restSeconds: 60 };
export const WEEKDAY_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;
/** 0 = segunda … 6 = domingo (semana começa na segunda, como no resto do app). */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

export interface SetLog {
  id: string;
  exerciseId: string;
  setNumber: number;
  reps: number;
  load: number;
  loadUnit: LoadUnit;
  status: "done" | "skipped";
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSession {
  id: string;
  routineId?: string;
  routineSessionId?: string;
  name: string;
  plan?: { exerciseId: string; targetSets: number; repMin: number; repMax: number; restSeconds: number; restAfterSeconds?: number; note?: string }[];
  startedAt: string;
  endedAt?: string;
  status: "in_progress" | "completed" | "interrupted" | "cancelled";
  setLogs: SetLog[];
}

export interface UserPreferences {
  id: "prefs";
  loadUnit: LoadUnit;
  theme: "light" | "dark" | "system";
  weekStart: "monday" | "sunday";
  defaultRestSeconds: number;
}

export const newId = () => crypto.randomUUID();
