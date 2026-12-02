import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ImagePlus, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button, EmptyState, Field, Logo, Panel } from "@/components/common";
import { errorText } from "@/components/account-forms";
import { useAdmin } from "@/components/admin-gate";
import { saveBrand } from "@/lib/account";
import { shrinkLogo } from "@/lib/brand";

// Nome e logo que os alunos deste personal veem.
export const Route = createFileRoute("/admin/marca")({ component: BrandPage });

function BrandPage() {
  const admin = useAdmin();
  if (!admin?.me.personal) return <EmptyState icon={Lock} title="Minha marca" description="Disponível quando o login estiver ligado." />;
  return <BrandForm key={admin.me.id} />;
}

function BrandForm() {
  const admin = useAdmin()!;
  const p = admin.me.personal!;
  const [nome, setNome] = useState(p.nome);
  const [marca, setMarca] = useState(p.marca ?? "");
  const [logo, setLogo] = useState(p.logo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try { setLogo(await shrinkLogo(file)); setError(""); } catch { setError("Não deu para usar essa imagem. Tente um PNG ou JPG."); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!nome.trim()) return setError("Informe seu nome.");
    setError("");
    setBusy(true);
    try {
      await saveBrand(admin.me.id, { nome: nome.trim(), marca: marca.trim() || null, logo });
      admin.reload();
      toast.success("Marca salva. Seus alunos passam a ver.");
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div><h1 className="text-4xl font-bold tracking-tight">Minha marca</h1><p className="text-sm text-muted-foreground">O nome e a logo que seus alunos veem no app.</p></div>
      <Panel>
        <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
          <Field id="br-nome" label="Seu nome"><Input id="br-nome" className="h-12" maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
          <Field id="br-marca" label="Nome da marca" hint="Sem marca, aparece o seu nome."><Input id="br-marca" className="h-12" maxLength={60} value={marca} onChange={(e) => setMarca(e.target.value)} /></Field>
          <div className="space-y-2">
            <p className="text-sm font-medium">Como vai aparecer</p>
            <div className="flex min-h-24 items-center justify-center rounded-xl bg-white p-3 ring-1 ring-border"><Logo brand={{ marca: marca.trim() || nome.trim() || "Sua marca", logo }} className="h-16" /></div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="min-h-11 cursor-pointer focus-within:ring-2 focus-within:ring-ring">
                <label><ImagePlus className="size-4" /> Escolher logo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
              </Button>
              {logo && <Button type="button" variant="ghost" className="min-h-11" onClick={() => setLogo(null)}><Trash2 className="size-4" /> Tirar logo</Button>}
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="min-h-12 w-full" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
        </form>
      </Panel>
    </div>
  );
}
