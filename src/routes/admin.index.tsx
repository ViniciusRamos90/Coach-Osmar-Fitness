import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ClipboardList, MoreVertical, Pencil, Plus, Smartphone, Trash2, UserPlus, Users } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button, ConfirmDialog, EmptyState, Field, LoadingState } from "@/components/common";
import { routineRepo, studentRepo, useRoutines, useStudents } from "@/lib/local/db";
import { useStore } from "@/lib/store";
import { createPlan, planDaysLabel } from "@/lib/local/routines";
import { LOCAL_STUDENT_ID, newId, type Routine, type Student } from "@/lib/local/models";

export const Route = createFileRoute("/admin/")({
  component: AdminStudents,
});

const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

function AdminStudents() {
  const students = useStudents();
  const routines = useRoutines();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Student | "new" | null>(null);
  const [assigning, setAssigning] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  if (!students || !routines) return <LoadingState />;

  const planOf = (s: Student) => routines.find((r) => r.status === "active" && (r.studentId ?? LOCAL_STUDENT_ID) === s.id);
  const newPlanFor = async (s: Student) => {
    const r = { ...createPlan(`Treino de ${s.name.split(" ")[0]}`, routines.length), studentId: s.id };
    if (await routineRepo.save(r, "Treino criado")) void navigate({ to: "/admin/treinos/$id", params: { id: r.id } });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Alunos</h1>
          <p className="text-sm text-muted-foreground">Cadastre alunos e atribua o treino de cada um.</p>
        </div>
        <Button className="min-h-11" onClick={() => setEditing("new")}><UserPlus className="size-4" /> Novo aluno</Button>
      </div>

      {students.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum aluno" description="Cadastre o primeiro aluno para montar o treino dele." action={<Button onClick={() => setEditing("new")}>Novo aluno</Button>} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {students.map((s) => {
            const plan = planOf(s);
            return (
              <li key={s.id} className="flex flex-col rounded-2xl bg-card p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-foreground" aria-hidden="true">{initials(s.name)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.goal || "Objetivo não informado"}</p>
                    {s.id === LOCAL_STUDENT_ID && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-brand"><Smartphone className="size-3" /> Este aparelho</span>}
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-10" aria-label={`Opções de ${s.name}`}><MoreVertical className="size-5" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(s)}><Pencil className="size-4" /> Editar dados</DropdownMenuItem>
                      {s.id !== LOCAL_STUDENT_ID && <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(s)}><Trash2 className="size-4" /> Remover aluno</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-3 flex-1 rounded-xl bg-surface p-3 text-sm">
                  {plan ? (
                    <>
                      <Link to="/admin/treinos/$id" params={{ id: plan.id }} className="font-semibold text-brand hover:underline">{plan.name}</Link>
                      <p className="text-xs text-muted-foreground">{planDaysLabel(plan)}</p>
                    </>
                  ) : <p className="text-muted-foreground">Sem treino atribuído</p>}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="outline" className="min-h-11 flex-1" onClick={() => setAssigning(s)}><ClipboardList className="size-4" /> {plan ? "Trocar treino" : "Atribuir treino"}</Button>
                  <Button className="min-h-11 flex-1" onClick={() => void newPlanFor(s)}><Plus className="size-4" /> Montar treino</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <StudentForm student={editing} onClose={() => setEditing(null)} />
      <AssignDialog student={assigning} routines={routines} onClose={() => setAssigning(null)} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Remover aluno?"
        description={deleting ? `${deleting.name} será removido. Os treinos dele continuam salvos, sem aluno.` : ""}
        confirmLabel="Remover" onConfirm={() => { if (deleting) void studentRepo.remove(deleting.id); setDeleting(null); }} />
    </div>
  );
}

function StudentForm({ student, onClose }: { student: Student | "new" | null; onClose: () => void }) {
  const current = student === "new" ? null : student;
  const key = student === "new" ? "new" : student?.id ?? "none";
  return (
    <Dialog open={student !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>{current ? "Editar aluno" : "Novo aluno"}</DialogTitle>
          <DialogDescription>Os dados ficam salvos neste aparelho por enquanto.</DialogDescription>
        </DialogHeader>
        <StudentFields key={key} current={current} onDone={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function StudentFields({ current, onDone }: { current: Student | null; onDone: () => void }) {
  const [name, setName] = useState(current?.name ?? "");
  const [goal, setGoal] = useState(current?.goal ?? "");
  const [phone, setPhone] = useState(current?.phone ?? "");
  const [notes, setNotes] = useState(current?.notes ?? "");
  const [error, setError] = useState("");
  const { updateProfile } = useStore();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Informe o nome do aluno."); return; }
    const s: Student = { id: current?.id ?? newId(), createdAt: current?.createdAt ?? new Date().toISOString(), name: name.trim(), goal: goal.trim(), phone: phone.trim(), notes: notes.trim() };
    if (!(await studentRepo.save(s, current ? "Aluno atualizado" : "Aluno cadastrado"))) return;
    if (s.id === LOCAL_STUDENT_ID) updateProfile({ name: s.name }); // o app do aluno mostra o mesmo nome
    onDone();
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <Field label="Nome" id="st-name" error={error}><Input id="st-name" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} autoFocus /></Field>
      <Field label="Objetivo" id="st-goal"><Input id="st-goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex.: ganhar massa, emagrecer" /></Field>
      <Field label="Telefone" id="st-phone"><Input id="st-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <Field label="Observações" id="st-notes"><Textarea id="st-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lesões, restrições, preferências…" /></Field>
      <DialogFooter><Button type="submit" className="min-h-11 w-full sm:w-auto">Salvar</Button></DialogFooter>
    </form>
  );
}

function AssignDialog({ student, routines, onClose }: { student: Student | null; routines: Routine[]; onClose: () => void }) {
  const list = [...routines].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Dialog open={!!student} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>Atribuir treino</DialogTitle>
          <DialogDescription>{student && `Escolha o treino de ${student.name}. O treino anterior dele volta para rascunho.`}</DialogDescription>
        </DialogHeader>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum treino criado ainda. Use "Montar treino".</p> : (
          <ul className="space-y-2">
            {list.map((r) => {
              const mine = r.status === "active" && (r.studentId ?? LOCAL_STUDENT_ID) === student?.id;
              return (
                <li key={r.id}>
                  <button type="button" disabled={mine} onClick={() => { if (student) void routineRepo.assign(r.id, student.id, `Treino atribuído a ${student.name}`).then(onClose); }}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-surface p-3 text-left hover:bg-elevated disabled:opacity-60">
                    <span className="min-w-0"><span className="block truncate font-semibold">{r.name}</span><span className="text-xs text-muted-foreground">{planDaysLabel(r)}</span></span>
                    <span className="shrink-0 text-sm font-medium text-primary">{mine ? "Atual" : "Atribuir"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
