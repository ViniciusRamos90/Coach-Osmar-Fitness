// Single data-access layer for the app's AppData.
// Frontend phase: data is kept on the device (localStorage), no login needed.
// Backend phase: swap these functions for database calls; the store's API stays the same.
// The previous Lovable Cloud (Supabase) version is in git history (commit 9adcce7).
import type { AppData, BodyMeasurement, UserProfile, Workout } from "./types";
import { todayISO } from "./format";

/** Fixed id of the single on-device user while there is no login. */
export const LOCAL_USER_ID = "local";
const KEY = "coach-osmar:appdata:v1";

export const emptyData = (): AppData => ({
  profile: { id: LOCAL_USER_ID, name: "", email: "", heightCm: 0, initialWeightKg: 0, goal: "", startDate: todayISO() },
  workouts: [],
  measurements: [],
});

function read(): AppData {
  const raw = localStorage.getItem(KEY);
  if (!raw) return emptyData();
  const d = JSON.parse(raw) as AppData;
  return { ...emptyData(), ...d, profile: { ...emptyData().profile, ...d.profile, id: LOCAL_USER_ID } };
}

function write(fn: (d: AppData) => AppData) {
  localStorage.setItem(KEY, JSON.stringify(fn(read())));
  window.dispatchEvent(new Event("coach-osmar:dados")); // avisa a sincronização
}

/** Leitura para a sincronização; dados corrompidos contam como vazios. */
export function readLocal(): AppData {
  try { return read(); } catch { return emptyData(); }
}

type Merge<T> = { put: T[]; del: string[] };
/** Aplica o que veio do servidor e avisa as telas. */
export function replaceLocal(w: Merge<Workout>, m: Merge<BodyMeasurement>) {
  if (!w.put.length && !w.del.length && !m.put.length && !m.del.length) return;
  const merge = <T extends { id: string }>(list: T[], x: Merge<T>) => {
    const gone = new Set([...x.del, ...x.put.map((i) => i.id)]);
    return [...x.put, ...list.filter((i) => !gone.has(i.id))];
  };
  const d = read();
  localStorage.setItem(KEY, JSON.stringify({ ...d, workouts: merge(d.workouts, w), measurements: merge(d.measurements, m) }));
  window.dispatchEvent(new Event("coach-osmar:dados-novos"));
}

export async function loadAll(): Promise<AppData> {
  return read();
}

export async function saveWorkout(w: Workout, isNew: boolean) {
  write((d) => ({ ...d, workouts: isNew ? [w, ...d.workouts] : d.workouts.map((x) => (x.id === w.id ? w : x)) }));
}
export async function deleteWorkout(id: string) {
  write((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
}

export async function saveMeasurement(m: BodyMeasurement, isNew: boolean) {
  write((d) => ({ ...d, measurements: isNew ? [m, ...d.measurements] : d.measurements.map((x) => (x.id === m.id ? m : x)) }));
}
export async function deleteMeasurement(id: string) {
  write((d) => ({ ...d, measurements: d.measurements.filter((x) => x.id !== id) }));
}

export async function saveProfile(p: UserProfile) {
  write((d) => ({ ...d, profile: { ...p, id: LOCAL_USER_ID } }));
}

/** Replaces all workouts and measurements with the demo set (explicit user action only). */
export async function replaceWithDemo(demo: AppData) {
  write((d) => ({ ...d, workouts: demo.workouts, measurements: demo.measurements }));
}
