import { useSyncExternalStore } from "react";

/** Marca do personal (nome e logo) mostrada no app. null = marca padrão (Coach Osmar). */
export interface Brand { marca: string; logo: string | null }

const KEY = "coach-osmar:marca";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let value: Brand | null = null;

function read(): Brand | null {
  let now: string | null = null;
  try { now = localStorage.getItem(KEY); } catch { /* sem armazenamento */ }
  if (now !== raw) {
    raw = now;
    try {
      const b = now ? (JSON.parse(now) as Brand) : null;
      value = b && typeof b.marca === "string" && b.marca.trim() ? { marca: b.marca, logo: typeof b.logo === "string" && b.logo.startsWith("data:image/") ? b.logo : null } : null;
    } catch { value = null; }
  }
  return value;
}

export function setBrand(b: Brand | null) {
  try { if (b) localStorage.setItem(KEY, JSON.stringify(b)); else localStorage.removeItem(KEY); } catch { /* sem armazenamento */ }
  listeners.forEach((l) => l());
}

export const useBrand = () => useSyncExternalStore((l) => { listeners.add(l); return () => void listeners.delete(l); }, read, () => null);

/** Diminui a imagem escolhida para caber no limite do banco, mantendo o fundo transparente. */
export async function shrinkLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (let max = 480; max >= 120; max -= 120) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL("image/png");
      if (out.length <= 300000) return out;
    }
    throw new Error("grande demais");
  } finally {
    URL.revokeObjectURL(url);
  }
}
