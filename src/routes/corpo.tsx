import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Info, Pencil, Plus, Ruler, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAnamnesis } from "@/components/onboarding";
import { useStore } from "@/lib/store";
import { bmi, bmiClass, currentWeight, latestWeightRecord, sortedMeasurements } from "@/lib/calc";
import { formatDate, formatHeight, formatKg, formatNumber } from "@/lib/format";
import { MEASUREMENT_FIELDS, type BodyMeasurement } from "@/lib/types";
import { Button, ConfirmDialog, EmptyState, Panel, SectionTitle } from "@/components/common";
import { WeightChart } from "@/components/charts";

export const Route = createFileRoute("/corpo")({
  head: () => ({
    meta: [
      { title: "Minha evolução — Coach Osmar" },
      { name: "description", content: "Peso, medidas corporais e IMC com gráfico de evolução." },
      { property: "og:title", content: "Minha evolução — Coach Osmar" },
      { property: "og:description", content: "Peso, medidas corporais e IMC." },
    ],
  }),
  component: Corpo,
});

const BODY_FIELDS = MEASUREMENT_FIELDS.filter((f) => f.key !== "weightKg");
const TABS = [
  { v: "peso", l: "Peso" },
  { v: "medidas", l: "Medidas" },
  { v: "avancado", l: "Avançado" },
] as const;

function Corpo() {
  const { data, openForm, deleteMeasurement } = useStore();
  const { profile, measurements } = data;
  const sorted = sortedMeasurements(measurements);
  const weight = currentWeight(profile, measurements);
  const lastW = latestWeightRecord(measurements);
  const diff = weight - profile.initialWeightKg;
  const [deleting, setDeleting] = useState<BodyMeasurement | null>(null);
  const { anamnesis } = useAnamnesis();
  const target = anamnesis?.targetKg ?? 0;
  const toGoal = target ? weight - target : null;
  const imc = bmi(weight, profile.heightCm);

  // latest and previous value for each body measure
  const latestOf = (k: keyof BodyMeasurement) => {
    const vals = sorted.filter((m) => m[k] != null);
    return { cur: vals[0]?.[k] as number | undefined, prev: vals[1]?.[k] as number | undefined, date: vals[0]?.date };
  };

  const weightCount = measurements.filter((m) => m.weightKg != null).length;
  const message =
    measurements.length === 0
      ? "Você ainda não registrou medições. Registre a primeira para iniciar seu acompanhamento."
      : weightCount < 2
        ? "Ainda não há medições suficientes para comparar. Registre outra medição de peso mais adiante."
        : `Desde o início, seu peso variou ${diff > 0 ? "+" : ""}${formatNumber(diff)} kg. Analise junto com medidas e objetivo — variação de peso sozinha não indica melhora ou piora.`;

  return (
    <div className="space-y-5 page-enter">
      <h1 className="sr-only">Meu corpo</h1>
      <section className="hero rounded-3xl p-6 text-center shadow-float">
        <p className="text-sm text-brand-foreground/75">Peso atual</p>
        <p className="num mt-1 text-6xl font-bold">{formatKg(weight)}</p>
        <p className="text-sm text-brand-foreground/75">{lastW ? `Atualizado em ${formatDate(lastW.date)}` : "Peso informado no início"}</p>
        <Button className="mt-4 min-h-11 bg-white text-brand hover:bg-white/90" onClick={() => openForm({ kind: "measurement" })}><Plus className="size-4" /> Registrar peso ou medidas</Button>
      </section>

      <Tabs defaultValue="peso">
        <TabsList className="grid h-12 w-full grid-cols-3 rounded-full bg-card p-1 shadow-card">
          {TABS.map((t) => (
            <TabsTrigger key={t.v} value={t.v} className="h-full rounded-full font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-[0_6px_14px_-8px_rgb(19_18_88/80%)]">{t.l}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="peso" className="mt-4 space-y-4">
          <Panel>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div><p className="text-xs text-muted-foreground"><span className="mr-1 inline-block size-2 rounded-full bg-primary" />Atual</p><p className="num mt-1 text-2xl font-bold text-primary">{formatKg(weight)}</p></div>
              <div><p className="text-xs text-muted-foreground"><span className="mr-1 inline-block size-2 rounded-full bg-brand" />Meta</p><p className="num mt-1 text-2xl font-bold text-brand">{target ? formatKg(target) : "—"}</p></div>
              <div><p className="text-xs text-muted-foreground">Até a meta</p><p className="num mt-1 text-2xl font-bold">{toGoal == null ? "—" : `${formatNumber(Math.abs(toGoal))} kg`}</p></div>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">Início: {formatKg(profile.initialWeightKg)} · variação {diff > 0 ? "+" : ""}{formatNumber(diff)} kg</p>
          </Panel>
          <WeightChart />
          <div className="flex gap-3 rounded-xl bg-card p-4 text-sm shadow-card">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p>{message}</p>
          </div>
        </TabsContent>

        <TabsContent value="medidas" className="mt-4 space-y-4">
          <Panel>
            <SectionTitle>Medidas corporais</SectionTitle>
            <div className="grid grid-cols-2 gap-3">
              {BODY_FIELDS.map((f) => {
                const { cur, prev, date } = latestOf(f.key);
                const d = cur != null && prev != null ? cur - prev : null;
                return (
                  <div key={f.key} className="rounded-xl bg-surface p-3">
                    <div className="text-xs text-muted-foreground">{f.label}</div>
                    <div className="num mt-1 text-xl font-bold">{cur != null ? `${formatNumber(cur)} ${f.unit}` : "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {d != null ? `${d > 0 ? "+" : ""}${formatNumber(d)} ${f.unit} vs. anterior` : date ? formatDate(date) : "Sem registro"}
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
          <div>
            <SectionTitle>Histórico</SectionTitle>
            {sorted.length === 0 ? (
              <EmptyState icon={Ruler} title="Nenhuma medida cadastrada" description="Registre peso e medidas para acompanhar sua evolução." action={<Button onClick={() => openForm({ kind: "measurement" })}>Registrar medidas</Button>} />
            ) : (
              <ul className="space-y-2">
                {sorted.map((m) => (
                  <li key={m.id} className="rounded-xl bg-card p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-medium tabular">{formatDate(m.date)}{m.id === lastW?.id && <span className="ml-2 text-xs text-primary">● mais recente</span>}</div>
                      <div className="flex">
                        <Button variant="ghost" size="icon" aria-label={`Editar medição de ${formatDate(m.date)}`} onClick={() => openForm({ kind: "measurement", initial: m })}><Pencil className="size-4" /></Button>
                        <Button variant="ghost" size="icon" aria-label={`Excluir medição de ${formatDate(m.date)}`} className="text-destructive hover:text-destructive" onClick={() => setDeleting(m)}><Trash2 className="size-4" /></Button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      {MEASUREMENT_FIELDS.filter((f) => m[f.key] != null).map((f) => (
                        <span key={f.key}>{f.label}: <span className="text-foreground tabular">{formatNumber(m[f.key] as number)} {f.unit}</span></span>
                      ))}
                    </div>
                    {m.notes && <p className="mt-1 text-xs text-muted-foreground">{m.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="avancado" className="mt-4 space-y-4">
          <Panel>
            <SectionTitle>Informações gerais</SectionTitle>
            <dl className="divide-y text-sm">
              {([
                ["Altura", formatHeight(profile.heightCm)],
                ["Peso", formatKg(weight)],
                ["IMC", imc == null ? "—" : `${formatNumber(imc)} kg/m²`],
                ["Classificação", bmiClass(imc)],
                ["Objetivo", profile.goal || "—"],
                ["Início do acompanhamento", formatDate(profile.startDate)],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
              ))}
            </dl>
          </Panel>
          <div className="flex gap-3 rounded-xl bg-card p-4 text-sm shadow-card">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <p>O IMC é uma referência geral e não diferencia músculo de gordura. Percentual de gordura e composição corporal virão das avaliações físicas feitas pelo seu personal.</p>
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Excluir medição?"
        description={deleting ? `O registro de ${formatDate(deleting.date)} será removido.` : ""}
        onConfirm={() => { if (deleting) { deleteMeasurement(deleting.id); toast.success("Medição excluída."); } setDeleting(null); }}
      />
    </div>
  );
}
