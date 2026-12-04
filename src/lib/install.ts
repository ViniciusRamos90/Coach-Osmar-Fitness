import { useSyncExternalStore } from "react";

// App instalável (ícone na tela inicial). Android/Chrome: o navegador oferece "instalar" e o app mostra o botão.
// iPhone/iPad: a Apple não deixa o app pedir; mostramos como fazer pelo Safari (Compartilhar → Adicionar à Tela de Início).

/** none = nada a mostrar (já instalado, ou navegador sem instalação) · prompt = botão Instalar · ios = instruções */
export type InstallMode = "none" | "prompt" | "ios";

interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

const DISMISS_KEY = "coach-osmar:instalar-depois";
const DISMISS_DAYS = 14;
const listeners = new Set<() => void>();
let deferred: InstallPromptEvent | null = null;
let installed = false;
let started = false;
const notify = () => listeners.forEach((l) => l());

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return installed || window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIOS(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints) {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1); // iPad novo se apresenta como Mac
}

/** Liga a escuta do navegador (uma vez) e registra o service worker na versão publicada. */
export function startInstall() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallPromptEvent; notify(); });
  window.addEventListener("appinstalled", () => { deferred = null; installed = true; notify(); });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* segue sem: o app funciona igual */ });
      // arquivos carregados antes do service worker existir: pede para ele guardar (app abre sem internet na próxima vez)
      void navigator.serviceWorker.ready.then((reg) => {
        const urls = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => /\/(assets|media|icons)\//.test(u));
        reg.active?.postMessage({ guardar: urls });
      }).catch(() => {});
    };
    if (document.readyState === "complete") register(); else window.addEventListener("load", register, { once: true });
  }
}

function mode(): InstallMode {
  if (isStandalone()) return "none";
  if (deferred) return "prompt";
  return isIOS() ? "ios" : "none";
}

export const useInstallMode = () => useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, mode, () => "none" as InstallMode);

/** Abre a janela de instalação do navegador. true = a pessoa instalou. */
export async function promptInstall() {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome === "accepted";
}

export function dismissedRecently(now = Date.now()) {
  try { const t = Number(localStorage.getItem(DISMISS_KEY)); return t > 0 && now - t < DISMISS_DAYS * 864e5; } catch { return false; }
}
export function dismiss() {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* sem armazenamento */ }
  notify();
}
