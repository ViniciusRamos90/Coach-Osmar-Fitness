import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Search, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useBrand, type Brand } from "@/lib/brand";
import { cn } from "@/lib/utils";
import type { WorkoutStatus } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/types";

/** Logo do app: a marca do personal quando houver, senão a do Coach Osmar. */
export function Logo({ className, brand }: { className?: string | undefined; brand?: Brand | null | undefined }) {
  const saved = useBrand();
  const b = brand === undefined ? saved : brand;
  if (b?.logo) return <img src={b.logo} alt={b.marca} className={cn("h-9 w-auto max-w-full object-contain", className)} />;
  if (b) return <span role="img" aria-label={b.marca} className={cn("flex h-9 max-w-64 items-center font-display text-xl font-bold leading-tight text-brand", className)}><span className="line-clamp-2">{b.marca}</span></span>;
  return <img src="/media/logo-sm.png" alt="Coach Osmar Bacchiega" width={320} height={154} className={cn("h-9 w-auto", className)} />;
}

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="eyebrow flex items-center gap-2 text-muted-foreground"><span className="h-3 w-1 rounded-full bg-primary" aria-hidden="true" />{children}</h2>
      {action}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl bg-card p-4 shadow-card md:p-5", className)}>{children}</section>;
}

export function MetricCard({ label, value, hint, icon: Icon, accent }: { label: string; value: ReactNode; hint?: ReactNode; icon?: LucideIcon; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {Icon && <Icon className={cn("size-4", accent && "text-primary")} aria-hidden="true" />}
      </div>
      <div className={cn("num mt-2 text-2xl font-bold md:text-3xl", accent && "text-primary")}>{value}</div>
      {hint && <div className="mt-1 truncate text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-brand/15 bg-card/60 px-6 py-10 text-center">
      <div className="mb-3 rounded-2xl bg-brand/5 p-3 ring-1 ring-brand/10">
        <Icon className="size-6 text-brand" aria-hidden="true" />
      </div>
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Excluir",
  onConfirm,
  destructive = true,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  destructive?: boolean;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className={cn(destructive && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SearchInput({ value, onChange, placeholder, label, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; autoFocus?: boolean }) {
  return (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input aria-label={label} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-10 bg-surface pl-9 pr-9" />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Limpar busca" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-medium transition-all duration-150 active:scale-[0.97]",
        active ? "bg-brand text-brand-foreground shadow-[0_6px_14px_-8px_rgb(19_18_88/80%)]" : "bg-card text-muted-foreground shadow-card hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function PeriodFilter<T extends number | null>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label="Período" className="inline-flex rounded-lg border bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150",
            o.value === value ? "bg-elevated text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const DAY_OPTIONS = [
  { value: 7, label: "7 dias" },
  { value: 30, label: "30 dias" },
  { value: 90, label: "90 dias" },
];

export function StatusBadge({ status }: { status: WorkoutStatus }) {
  const cls = {
    concluido: "border-success/40 text-success",
    nao_realizado: "border-destructive/40 text-destructive",
    planejado: "border-warning/40 text-warning",
  }[status];
  const dot = { concluido: "●", nao_realizado: "✕", planejado: "○" }[status];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", cls)}>
      <span aria-hidden="true">{dot}</span>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-md bg-elevated px-2 py-0.5 text-xs text-muted-foreground">{children}</span>;
}

export function Field({ id, label, error, children, hint }: { id: string; label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true">
      <div className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      <span className="sr-only">Carregando</span>
    </div>
  );
}

export { Button };
