import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SessionSets, sessionWhen } from "@/components/session-details";
import { calendarWeek, type CalendarDay } from "@/lib/local/progress";
import { todayPlan, weekLetters } from "@/lib/local/session";
import type { Routine, WorkoutSession } from "@/lib/local/models";
import { cn } from "@/lib/utils";

const DAY = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const short = (d: Date) => d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
const long = (d: Date) => d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** Semana tocável: o que foi treinado em cada dia e o que está marcado. Setas voltam às semanas anteriores. */
export function WeekCalendar({ sessions, routines }: { sessions: WorkoutSession[]; routines: Routine[] }) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<CalendarDay | null>(null);
  const days = calendarWeek(sessions, routines, offset);
  const today = todayPlan(routines, sessions);
  const plan = today?.routine ?? null;
  const planned = weekLetters(plan);
  const wd = (d: Date) => (d.getDay() + 6) % 7;
  /** Letra marcada pelo personal para um dia de hoje em diante. */
  const next = (d: CalendarDay) => {
    if (d.isPast) return null;
    if (d.isToday && today?.kind === "sequence") return String.fromCharCode(65 + today.index);
    return planned[wd(d.date)] ?? null;
  };
  const title = offset === 0 ? "Esta semana" : offset === -1 ? "Semana passada" : `${short(days[0]!.date)} a ${short(days[6]!.date)}`;

  return (
    <section aria-label="Calendário de treinos">
      <div className="mb-1 flex items-center justify-between">
        <Button variant="ghost" size="icon" className="size-11" aria-label="Semana anterior" onClick={() => setOffset(offset - 1)}><ChevronLeft className="size-5" /></Button>
        <p className="text-sm font-semibold" aria-live="polite">{title}</p>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Próxima semana" disabled={offset === 0} onClick={() => setOffset(offset + 1)}><ChevronRight className="size-5" /></Button>
      </div>
      <ul className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const did = d.sessions.length > 0;
          const mark = did ? d.letters.join("") : next(d) ?? "";
          return (
            <li key={d.date.toISOString()}>
              <button type="button" onClick={() => setOpen(d)}
                className={cn("flex w-full flex-col items-center gap-1 rounded-xl py-2 text-xs shadow-card transition-transform active:scale-95", d.isToday ? "hero shadow-float" : "bg-card")}>
                <span className={d.isToday ? "font-semibold" : "text-muted-foreground"}>{DAY[wd(d.date)]}</span>
                <span className="num text-lg font-bold">{d.date.getDate()}</span>
                <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold", did ? "bg-success text-white" : d.isToday ? "text-white" : "text-brand")}>{mark}</span>
                <span className="sr-only">{` ${long(d.date)}: ${did ? `treinou ${d.letters.join(", ")}` : next(d) ? `treino ${next(d)} marcado` : d.isPast ? "não treinou" : "sem treino marcado"}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-center text-xs text-muted-foreground">Toque num dia. Verde = treino feito.</p>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {open && (
            <>
              <DialogHeader className="text-left">
                <DialogTitle className="pr-6 first-letter:uppercase">{long(open.date)}</DialogTitle>
                <DialogDescription>
                  {open.sessions.length ? `Você treinou: ${open.letters.map((l) => (l === "✓" ? "treino livre" : `Treino ${l}`)).join(", ")}.`
                    : next(open) ? `Treino ${next(open)} marcado para este dia.`
                    : open.isPast ? "Você não treinou neste dia." : "Nenhum treino marcado para este dia."}
                </DialogDescription>
              </DialogHeader>
              {open.sessions.map((s) => (
                <div key={s.id} className="space-y-3">
                  <div><p className="font-semibold">{s.name}</p><p className="text-sm text-muted-foreground">{sessionWhen(s)}</p></div>
                  <SessionSets session={s} />
                </div>
              ))}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
