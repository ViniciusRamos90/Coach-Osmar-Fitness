import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { AppData, BodyMeasurement, UserProfile, Workout } from "./types";
import { createSeedData } from "@/data/mock";
import * as db from "./db";

type FormState =
  | { kind: "workout"; initial?: Partial<Workout> }
  | { kind: "measurement"; initial?: BodyMeasurement }
  | null;

interface Store {
  data: AppData;
  /** True once the on-device data has loaded. */
  hydrated: boolean;
  addWorkout: (w: Omit<Workout, "id">) => Workout;
  updateWorkout: (w: Workout) => void;
  deleteWorkout: (id: string) => void;
  addMeasurement: (m: Omit<BodyMeasurement, "id">) => void;
  updateMeasurement: (m: BodyMeasurement) => void;
  deleteMeasurement: (id: string) => void;
  updateProfile: (p: Partial<UserProfile>) => void;
  resetData: () => void;
  form: FormState;
  openForm: (f: FormState) => void;
}

const Ctx = createContext<Store | null>(null);

const newId = () => crypto.randomUUID();

function errorMessage(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/quota/i.test(msg)) return "Sem espaço no aparelho para salvar.";
  return "Não foi possível salvar. Tente novamente.";
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(db.emptyData);
  const [loaded, setLoaded] = useState(false);
  const [form, openForm] = useState<FormState>(null);

  const reload = useCallback(async () => {
    try {
      setData(await db.loadAll());
    } catch (e) {
      toast.error("Não foi possível carregar seus dados.", { description: errorMessage(e) });
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
    const on = () => void reload();
    window.addEventListener("coach-osmar:dados-novos", on); // chegou coisa do servidor
    return () => window.removeEventListener("coach-osmar:dados-novos", on);
  }, [reload]);

  /** Apply an optimistic change locally, persist it, and reload from storage on failure. */
  const persist = useCallback(
    (apply: (d: AppData) => AppData, op: () => Promise<void>) => {
      setData(apply);
      op().catch((e) => {
        toast.error(errorMessage(e));
        void reload();
      });
    },
    [reload],
  );

  const addWorkout = useCallback(
    (w: Omit<Workout, "id">) => {
      const created: Workout = { ...w, id: newId(), exercises: w.exercises.map((e) => ({ ...e, id: newId() })) };
      persist((d) => ({ ...d, workouts: [created, ...d.workouts] }), () => db.saveWorkout(created, true));
      return created;
    },
    [persist],
  );

  const value = useMemo<Store>(
    () => ({
      data,
      hydrated: loaded,
      addWorkout,
      updateWorkout: (w) =>
        persist((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? w : x)) }), () => db.saveWorkout(w, false)),
      deleteWorkout: (id) =>
        persist((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }), () => db.deleteWorkout(id)),
      addMeasurement: (m) => {
        const created = { ...m, id: newId() };
        persist((d) => ({ ...d, measurements: [created, ...d.measurements] }), () => db.saveMeasurement(created, true));
      },
      updateMeasurement: (m) =>
        persist((d) => ({ ...d, measurements: d.measurements.map((x) => (x.id === m.id ? m : x)) }), () => db.saveMeasurement(m, false)),
      deleteMeasurement: (id) =>
        persist((d) => ({ ...d, measurements: d.measurements.filter((x) => x.id !== id) }), () => db.deleteMeasurement(id)),
      updateProfile: (p) => {
        const next = { ...data.profile, ...p };
        persist((d) => ({ ...d, profile: next }), () => db.saveProfile(next));
      },
      resetData: () => {
        const seed = createSeedData();
        const demo: AppData = {
          profile: data.profile,
          workouts: seed.workouts.map((w) => ({ ...w, id: newId(), exercises: w.exercises.map((e) => ({ ...e, id: newId() })) })),
          measurements: seed.measurements.map((m) => ({ ...m, id: newId() })),
        };
        persist(() => demo, () => db.replaceWithDemo(demo));
      },
      form,
      openForm,
    }),
    [data, loaded, form, addWorkout, persist],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
