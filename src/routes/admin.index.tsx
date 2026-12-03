import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, ClipboardList, IdCard, KeyRound, LineChart, MoreVertical, Pencil, Plus, Send, Smartphone, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button, ConfirmDialog, EmptyState, Field, LoadingState } from "@/components/common";
import { routineRepo, studentRepo, useRoutines, useStudents } from "@/lib/local/db";
import { useStore } from "@/lib/store";
import { createPlan, planDaysLabel } from "@/lib/local/routines";
import { inviteMessage } from "@/lib/local/invite";
import { errorText, ShareLink } from "@/components/account-forms";
import { useAdmin } from "@/components/admin-gate";
import { deleteStudent, ensureStudent, rpc, studentInviteLink } from "@/lib/account";
import { useBrand } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { LOCAL_STUDENT_ID, isEmail, newId, planNameFor, type Routine, type Student } from "@/lib/local/models";
import { cn } from "@/lib/utils";
import { AnamnesisCard } from "@/components/anamnesis-card";

export const Route = createFileRoute("/admin/")({
  component: AdminStudents,
});

const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
/** Aluno dono do treino agora (só treinos ativos têm dono; antigos sem aluno contam como deste aparelho). */
const ownerOf = (r: Routine) => (r.status === "active" ? r.studentId ?? LOCAL_STUDENT_ID : null);

function AdminStudents() {
  const admin = useAdmin();
  const everyone = useStudents();
  const students = admin ? everyone?.filter((s) => s.id !== LOCAL_STUDENT_ID) : everyone; // com conta, o "aluno deste aparelho" não existe
  const routines = useRoutines();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<Student | "new" | null>(null);
  const [assigning, setAssigning] = useState<Student | null>(null);
  const [inviting, setInviting] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [viewing, setViewing] = useState<Student | null>(null);
  const busy = useRef(false); // toque duplo não cria dois treinos
  if (!students || !routines) return <LoadingState />;

  const planOf = (s: Student) => routines.find((r) => ownerOf(r) === s.id);
  /** Abre o treino do aluno; se ele não tiver, cria um já atribuído (não duplica a cada toque). */
  const openPlanFor = async (s: Student) => {
    if (busy.current) return;
    busy.current = true;
    try { await openOrCreate(s); } finally { busy.current = false; }
  };
  const openOrCreate = async (s: Student) => {
    // pergunta ao banco na hora: a lista da tela pode estar atrasada num toque duplo
    const current = (await routineRepo.all()).find((r) => ownerOf(r) === s.id);
    if (current) { await navigate({ to: "/admin/treinos/$id", params: { id: current.id } }); return; }
    const r = { ...createPlan(planNameFor(s.name), routines.length), studentId: s.id };
    if ((await routineRepo.save(r, "")) && (await routineRepo.assign(r.id, s.id, `Treino criado para ${s.name}`))) {
      await navigate({ to: "/admin/treinos/$id", params: { id: r.id } });
    }
  };

  const remove = async (s: Student) => {
    try { if (admin) await deleteStudent(s.id); } catch (e) { toast.error(errorText(e)); return; }
    await studentRepo.remove(s.id);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Alunos</h1>
          <p className="text-sm text-muted-foreground">Cadastre o aluno, envie o convite e monte o treino dele.</p>
        </div>
        <Button className="min-h-11" onClick={() => setEditing("new")}><UserPlus className="size-4" /> Novo aluno</Button>
      </div>

      {students.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum aluno" description="Cadastre o primeiro aluno para montar o treino dele." action={<Button onClick={() => setEditing("new")}>Novo aluno</Button>} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
          {students.map((s) => {
            const plan = planOf(s);
            const isDevice = s.id === LOCAL_STUDENT_ID;
            return (
              <li key={s.id} className="flex min-w-0 flex-col rounded-2xl bg-card p-4 shadow-card" aria-label={s.name}>
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-brand-foreground" aria-hidden="true">{initials(s.name)}</span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => setViewing(s)} className="block max-w-full truncate text-left font-semibold hover:text-primary hover:underline">{s.name}</button>
                    <p className="truncate text-xs text-muted-foreground">{admin ? s.goal || "Sem objetivo" : <>{s.email || "Sem e-mail"}{s.goal ? ` · ${s.goal}` : ""}</>}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {isDevice && <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-brand"><Smartphone className="size-3" /> Este aparelho</span>}
                      {!isDevice && (s.invitedAt
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-medium text-[#14532d]"><CheckCircle2 className="size-3" /> Convite enviado {formatDate(s.invitedAt.slice(0, 10))}</span>
                        : <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-foreground">Convite pendente</span>)}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-10" aria-label={`Opções de ${s.name}`}><MoreVertical className="size-5" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setViewing(s)}><IdCard className="size-4" /> Ver perfil</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setEditing(s)}><Pencil className="size-4" /> Editar dados</DropdownMenuItem>
                      {!isDevice && <DropdownMenuItem onSelect={() => setInviting(s)}><Send className="size-4" /> {s.invitedAt ? "Reenviar convite" : "Enviar convite"}</DropdownMenuItem>}
                      <DropdownMenuItem onSelect={() => setAssigning(s)}><ClipboardList className="size-4" /> Atribuir treino existente</DropdownMenuItem>
                      {!isDevice && <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(s)}><Trash2 className="size-4" /> Remover aluno</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-3 flex-1 rounded-xl bg-surface p-3 text-sm">
                  {plan ? (
                    <>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Treino atual</p>
                      <Link to="/admin/treinos/$id" params={{ id: plan.id }} className="font-semibold text-brand hover:underline">{plan.name}</Link>
                      <p className="text-xs text-muted-foreground">{planDaysLabel(plan)}</p>
                    </>
                  ) : <p className="text-muted-foreground">Sem treino atribuído</p>}
                </div>
                {admin && <Button variant="outline" asChild className="mt-3 min-h-11"><Link to="/admin/alunos/$id" params={{ id: s.id }}><LineChart className="size-4" /> Ver evolução</Link></Button>}
                <div className="mt-3 flex gap-2">
                  {!isDevice && !s.invitedAt && <Button variant="outline" className="min-h-11 flex-1" onClick={() => setInviting(s)}><Send className="size-4" /> Convidar</Button>}
                  <Button className="min-h-11 flex-1" onClick={() => void openPlanFor(s)}>{plan ? <><Pencil className="size-4" /> Editar treino</> : <><Plus className="size-4" /> Montar treino</>}</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <StudentForm student={editing} onClose={() => setEditing(null)} onCreated={(s) => void setTimeout(() => setInviting(s), 250)} />
      <ProfileDialog student={viewing ? students.find((x) => x.id === viewing.id) ?? viewing : null} onClose={() => setViewing(null)} />
      <InviteDialog student={inviting} onClose={() => setInviting(null)} />
      <AssignDialog student={assigning} routines={routines} students={students} onClose={() => setAssigning(null)} />
      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)} title="Remover aluno?"
        description={deleting ? `${deleting.name} será removido${admin ? ", junto com a conta no app e todo o histórico" : ""}. Os treinos montados continuam salvos, sem aluno.` : ""}
        confirmLabel="Remover" onConfirm={() => { if (deleting) void remove(deleting); setDeleting(null); }} />
    </div>
  );
}

function StudentForm({ student, onClose, onCreated }: { student: Student | "new" | null; onClose: () => void; onCreated: (s: Student) => void }) {
  const current = student === "new" ? null : student;
  const key = student === "new" ? "new" : student?.id ?? "none";
  return (
    <Dialog open={student !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>{current ? "Editar aluno" : "Novo aluno"}</DialogTitle>
          <DialogDescription>{current ? "Atualize os dados do aluno." : "Depois de salvar, envie o link do convite para o aluno."}</DialogDescription>
        </DialogHeader>
        <StudentFields key={key} current={current} onDone={(s) => { onClose(); if (!current) onCreated(s); }} />
      </DialogContent>
    </Dialog>
  );
}

function StudentFields({ current, onDone }: { current: Student | null; onDone: (s: Student) => void }) {
  const isDevice = current?.id === LOCAL_STUDENT_ID;
  const online = !!useAdmin(); // com conta, é o aluno que informa o e-mail
  const [name, setName] = useState(current?.name ?? "");
  const [email, setEmail] = useState(current?.email ?? "");
  const [goal, setGoal] = useState(current?.goal ?? "");
  const [phone, setPhone] = useState(current?.phone ?? "");
  const [notes, setNotes] = useState(current?.notes ?? "");
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const { updateProfile } = useStore();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!name.trim()) errs.name = "Informe o nome do aluno.";
    if (!isDevice && !online && !email.trim()) errs.email = "Informe o e-mail do aluno.";
    else if (email.trim() && !isEmail(email)) errs.email = "E-mail inválido. Ex.: nome@gmail.com";
    setErrors(errs);
    if (errs.name || errs.email) return;
    const s: Student = { ...current, id: current?.id ?? newId(), createdAt: current?.createdAt ?? new Date().toISOString(), name: name.trim(), email: email.trim().toLowerCase(), goal: goal.trim(), phone: phone.trim(), notes: notes.trim() };
    if (!(await studentRepo.save(s, current ? "Aluno atualizado" : "Aluno cadastrado"))) return;
    if (isDevice) updateProfile({ name: s.name, ...(s.email ? { email: s.email } : {}) }); // o app do aluno mostra o mesmo nome
    onDone(s);
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
      <Field label="Nome" id="st-name" error={errors.name}><Input id="st-name" value={name} onChange={(e) => { setName(e.target.value); setErrors({ ...errors, name: undefined }); }} autoFocus /></Field>
      {!online && <Field label={isDevice ? "E-mail (opcional)" : "E-mail"} id="st-email" error={errors.email}>
        <Input id="st-email" type="email" inputMode="email" autoComplete="off" value={email} placeholder="nome@gmail.com" onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: undefined }); }} />
      </Field>}
      <Field label="Telefone (WhatsApp)" id="st-phone"><Input id="st-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-9999" /></Field>
      <Field label="Objetivo" id="st-goal"><Input id="st-goal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex.: ganhar massa, emagrecer" /></Field>
      <Field label="Observações" id="st-notes"><Textarea id="st-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Lesões, restrições, preferências…" /></Field>
      <DialogFooter><Button type="submit" className="min-h-11 w-full sm:w-auto">Salvar</Button></DialogFooter>
    </form>
  );
}

function InviteDialog({ student, onClose }: { student: Student | null; onClose: () => void }) {
  // Convite só por link: o personal compartilha ou copia e envia como preferir. Só marcamos "enviado" quando ele confirma.
  const [asked, setAsked] = useState(false);
  useEffect(() => setAsked(false), [student?.id]);
  const online = !!useAdmin();
  const brand = useBrand();
  const [server, setServer] = useState<{ link: string; kind: "convite" | "senha" | "pronto" } | { error: string } | null>(null);
  const id = student?.id, name = student?.name;
  const load = useCallback(async (fresh = false) => {
    if (!online || !id || !name) return;
    setServer(null);
    try { setServer((await ensureStudent({ id, name })) ? { link: "", kind: "pronto" } : { link: await studentInviteLink(id, fresh), kind: "convite" }); }
    catch (e) { setServer({ error: errorText(e) }); }
  }, [online, id, name]);
  useEffect(() => { void load(); }, [load]);
  const resetPassword = async () => {
    if (!id) return;
    try { setServer({ link: `${window.location.origin}/nova-senha#${await rpc<string>("link_senha_aluno", { aluno: id })}`, kind: "senha" }); }
    catch (e) { toast.error(errorText(e)); }
  };
  const link = server && "link" in server ? server : null;
  const msg = student && (!online || link?.kind === "convite") ? inviteMessage(typeof window === "undefined" ? "" : window.location.origin, student, online ? { link: link?.link, marca: brand?.marca } : {}) : null;
  const confirmSent = () => { if (student) void studentRepo.save({ ...student, invitedAt: new Date().toISOString() }, "Convite marcado como enviado"); onClose(); };
  return (
    <Dialog open={!!student} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>Convidar {student?.name.split(" ")[0]}</DialogTitle>
          <DialogDescription>O aluno recebe o link para abrir o app no celular e fazer o cadastro.</DialogDescription>
        </DialogHeader>
        {online && !server && <LoadingState />}
        {online && server && "error" in server && <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{server.error}</p><Button className="min-h-11" onClick={() => void load()}>Tentar de novo</Button></div>}
        {link?.kind === "pronto" && <div className="space-y-3"><p className="text-sm">Este aluno já fez o cadastro.</p><Button variant="outline" className="min-h-11 w-full" onClick={() => void resetPassword()}><KeyRound className="size-4" /> Gerar link de nova senha</Button></div>}
        {link?.kind === "senha" && <div className="space-y-3"><p className="text-sm">Link de nova senha. Funciona uma vez e vence em 24 horas.</p><p className="select-all break-all rounded-xl bg-surface p-3 text-xs">{link.link}</p><ShareLink link={link.link} text={link.link} /></div>}
        {student && msg && (
          <div className="space-y-3">
            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-surface p-3 font-sans text-xs text-muted-foreground">{msg.body}</pre>
            <ShareLink link={msg.link} text={msg.body} onSent={() => setAsked(true)} />
            {asked && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface p-3 text-sm">
                <span className="flex-1">Você conseguiu enviar o convite?</span>
                <Button size="sm" className="min-h-10" onClick={confirmSent}><CheckCircle2 className="size-4" /> Sim, enviei</Button>
                <Button size="sm" variant="ghost" className="min-h-10" onClick={() => setAsked(false)}>Ainda não</Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Envie o link para o aluno da forma que preferir.{online && " Funciona uma vez e vence em 7 dias."}</p>
            {online && <button type="button" className="min-h-11 text-sm font-medium text-primary hover:underline" onClick={() => void load(true)}>Gerar outro link (cancela o anterior)</button>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({ student, routines, students, onClose }: { student: Student | null; routines: Routine[]; students: Student[]; onClose: () => void }) {
  const nameOf = (id: string | null) => students.find((s) => s.id === id)?.name;
  const list = [...routines].sort((a, b) => Number(!!ownerOf(a)) - Number(!!ownerOf(b)) || a.name.localeCompare(b.name));
  return (
    <Dialog open={!!student} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader className="text-left">
          <DialogTitle>Escolher treino para {student?.name}</DialogTitle>
          <DialogDescription>Lista dos treinos já montados. Ao escolher, o treino passa a ser de {student?.name.split(" ")[0]}.</DialogDescription>
        </DialogHeader>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum treino montado ainda. Feche e use "Montar treino".</p> : (
          <ul className="space-y-2">
            {list.map((r) => {
              const owner = ownerOf(r);
              const mine = owner === student?.id;
              return (
                <li key={r.id}>
                  <button type="button" disabled={mine} onClick={() => { if (student) void routineRepo.assign(r.id, student.id, `Treino atribuído a ${student.name}`).then(onClose); }}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl bg-surface p-3 text-left hover:bg-elevated disabled:opacity-60">
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5"><ClipboardList className="size-4 shrink-0 text-brand" /><span className="truncate font-semibold">{r.name}</span></span>
                      <span className="block text-xs text-muted-foreground">{planDaysLabel(r)}</span>
                      <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium", owner ? "bg-card text-foreground" : "bg-card text-muted-foreground")}>
                        {mine ? "Já é o treino dele" : owner ? `Hoje com ${nameOf(owner) ?? "outro aluno"} (será transferido)` : "Sem aluno"}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-medium text-primary">{mine ? "Atual" : "Escolher"}</span>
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

function ProfileDialog({ student, onClose }: { student: Student | null; onClose: () => void }) {
  const rows: [string, string][] = student ? [
    ["E-mail", student.email || "—"],
    ["Telefone", student.phone || "—"],
    ["Objetivo", student.goal || "—"],
    ["Cadastrado no painel", formatDate(student.createdAt.slice(0, 10))],
    ["Convite", student.invitedAt ? `Enviado em ${formatDate(student.invitedAt.slice(0, 10))}` : student.id === LOCAL_STUDENT_ID ? "—" : "Pendente"],
  ] : [];
  return (
    <Dialog open={!!student} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="text-left">
          <DialogTitle>{student?.name}</DialogTitle>
          <DialogDescription>Perfil do aluno: dados de contato e respostas do cadastro.</DialogDescription>
        </DialogHeader>
        {student && (
          <div className="space-y-4">
            <dl className="rounded-2xl bg-surface p-3">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
              ))}
            </dl>
            {student.notes && <p className="rounded-2xl bg-surface p-3 text-sm"><strong>Observações:</strong> {student.notes}</p>}
            <AnamnesisCard anamnesis={student.anamnesis} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
