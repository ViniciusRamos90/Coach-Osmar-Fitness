import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ClipboardList, Copy, MoreVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button, ConfirmDialog, EmptyState, LoadingState } from "@/components/common";
import { routineRepo, useRoutines, useStudents } from "@/lib/local/db";
import { createPlan, duplicateRoutine, exerciseCount, planLabel } from "@/lib/local/routines";
import { LOCAL_STUDENT_ID, type Routine } from "@/lib/local/models";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/treinos/")({
  component: AdminPlans,
});

function AdminPlans() {
  const routines = useRoutines();
  const students = useStudents();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<Routine | null>(null);
  const busy = useRef(false); // toque duplo não cria dois treinos
  if (!routines || !students) return <LoadingState />;

  const studentName = (r: Routine) => (r.status === "active" ? students.find((s) => s.id === (r.studentId ?? LOCAL_STUDENT_ID))?.name : undefined);
  const list = [...routines].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const create = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = createPlan("Novo treino", routines.length);
      if (await routineRepo.save(r, "Treino criado")) await navigate({ to: "/admin/treinos/$id", params: { id: r.id } });
    } finally { busy.current = false; }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Treinos</h1>
          <p className="text-sm text-muted-foreground">Monte os treinos A, B, C… e atribua a um aluno. O aluno escolhe qual fazer em cada dia.</p>
        </div>
        <Button className="min-h-11" onClick={() => void create()}><Plus className="size-4" /> Novo treino</Button>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Nenhum treino criado" description="Crie o primeiro treino (A, B, C…) e escolha os dias de cada um." action={<Button onClick={() => void create()}>Novo treino</Button>} />
      ) : (
        <ul className="space-y-2">
          {list.map((r) => {
            const who = studentName(r);
            return (
              <li key={r.id} className="flex items-center gap-2 rounded-2xl bg-card p-2 pl-4 shadow-card">
                <Link to="/admin/treinos/$id" params={{ id: r.id }} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-1 md:flex-row md:items-center md:gap-6">
                  <span className="min-w-0 md:w-64">
                    <span className="block truncate font-semibold hover:text-primary">{r.name}</span>
                    <span className="text-xs text-muted-foreground">{r.sessions.map((_, i) => String.fromCharCode(65 + i)).join(" · ")} · {exerciseCount(r)} exercícios</span>
                  </span>
                  <span className="truncate text-xs text-muted-foreground md:flex-1 md:text-sm">{planLabel(r)}</span>
                  <span className={cn("mt-1 w-fit rounded-full px-2.5 py-0.5 text-xs font-medium md:mt-0", who ? "bg-success/12 text-[#14532d]" : "bg-surface text-muted-foreground")}>{who ? `Aluno: ${who}` : "Sem aluno"}</span>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={`Opções de ${r.name}`}><MoreVertical className="size-5" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild><Link to="/admin/treinos/$id" params={{ id: r.id }}><Pencil className="size-4" /> Editar</Link></DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => { const { studentId: _s, ...rest } = r; void routineRepo.save(duplicateRoutine(rest, routines.length), "Treino duplicado"); }}><Copy className="size-4" /> Duplicar</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(r)}><Trash2 className="size-4" /> Excluir</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Excluir treino?"
        description={deleting ? `"${deleting.name}" será excluído${studentName(deleting) ? ` e ${studentName(deleting)} ficará sem treino` : ""}. O histórico de treinos feitos continua.` : ""}
        onConfirm={() => { if (deleting) void routineRepo.remove(deleting.id); setDeleting(null); }} />
    </div>
  );
}
