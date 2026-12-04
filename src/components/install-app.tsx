import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/common";
import { dismiss, dismissedRecently, promptInstall, useInstallMode } from "@/lib/install";

/** Botão que instala (Android) ou ensina a instalar (iPhone). Some quando o app já está instalado. */
function useInstall() {
  const mode = useInstallMode();
  const [help, setHelp] = useState(false);
  const install = async () => {
    if (mode === "ios") return setHelp(true);
    if (await promptInstall()) toast.success("Pronto! O app está na sua tela inicial.");
  };
  return { mode, install, dialog: <IOSHelp open={help} onOpenChange={setHelp} /> };
}

/** Cartão no início da tela; "Agora não" esconde por 14 dias. */
export function InstallBanner() {
  const { mode, install, dialog } = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(dismissedRecently()), [mode]);
  if (mode === "none" || hidden) return dialog;
  return (
    <section aria-label="Instalar o app" className="flex items-center gap-3 rounded-2xl bg-card p-3 shadow-card">
      <img src="/icons/icon-192.png" alt="" className="size-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-tight">Instale o app</p>
        <p className="text-xs text-muted-foreground">Fica na tela inicial do celular e abre em tela cheia.</p>
      </div>
      <Button className="min-h-11 shrink-0" onClick={() => void install()}><Download className="size-4" /> Instalar</Button>
      <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label="Agora não" onClick={() => { dismiss(); setHidden(true); }}><X className="size-4" /></Button>
      {dialog}
    </section>
  );
}

/** Botão fixo (no perfil): continua disponível mesmo depois de "Agora não". */
export function InstallButton() {
  const { mode, install, dialog } = useInstall();
  if (mode === "none") return dialog;
  return <><Button variant="outline" size="lg" className="min-h-12 w-full" onClick={() => void install()}><Download className="size-4" /> Instalar app no celular</Button>{dialog}</>;
}

function IOSHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Instalar no iPhone</DialogTitle>
          <DialogDescription>Leva 3 toques e é só uma vez.</DialogDescription>
        </DialogHeader>
        <ol className="space-y-3 text-sm">
          <li className="flex gap-3"><Step n={1} /><span>Abra este app no <strong>Safari</strong>. Se abriu pelo WhatsApp ou Instagram, toque no menu e escolha <strong>Abrir no Safari</strong>.</span></li>
          <li className="flex gap-3"><Step n={2} /><span>Toque em <strong>Compartilhar</strong> <Share className="inline size-4 align-text-bottom" aria-label="(ícone de quadrado com seta para cima)" /> na barra do Safari.</span></li>
          <li className="flex gap-3"><Step n={3} /><span>Role e toque em <strong>Adicionar à Tela de Início</strong> <SquarePlus className="inline size-4 align-text-bottom" aria-hidden="true" />, depois em <strong>Adicionar</strong>.</span></li>
        </ol>
        <p className="text-xs text-muted-foreground">O ícone do Coach Osmar aparece na tela inicial. Abra o app sempre por ele.</p>
        <Button size="lg" className="min-h-12 w-full" onClick={() => onOpenChange(false)}>Entendi</Button>
      </DialogContent>
    </Dialog>
  );
}

const Step = ({ n }: { n: number }) => <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>;
