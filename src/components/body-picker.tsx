import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { MUSCLE_LABEL, type Muscle } from "@/lib/local/models";
import { cn } from "@/lib/utils";

// Mapa anatômico (imagens em public/body, fundo transparente). Coordenadas em pixels da imagem original:
// x,y = marcador sobre o músculo; ly = altura da linha do rótulo; side = lado do rótulo.
type Spot = { m: Muscle; x: number; y: number; side: "l" | "r"; ly: number };
type View = { src: string; w: number; h: number; spots: Spot[] };

const FRONT: View = {
  src: "/body/frente.webp", w: 603, h: 970,
  spots: [
    { m: "ombros", x: 160, y: 282, side: "l", ly: 215 },
    { m: "peito", x: 250, y: 290, side: "l", ly: 305 },
    { m: "biceps", x: 148, y: 362, side: "l", ly: 395 },
    { m: "obliquos", x: 232, y: 440, side: "l", ly: 485 },
    { m: "abdutores", x: 198, y: 585, side: "l", ly: 575 },
    { m: "quadriceps", x: 242, y: 700, side: "l", ly: 700 },
    { m: "cardio", x: 345, y: 305, side: "r", ly: 215 },
    { m: "abdomen", x: 302, y: 418, side: "r", ly: 365 },
    { m: "antebracos", x: 492, y: 505, side: "r", ly: 470 },
    { m: "adutores", x: 330, y: 618, side: "r", ly: 615 },
  ],
};
const BACK: View = {
  src: "/body/costas.webp", w: 617, h: 990,
  spots: [
    { m: "triceps", x: 135, y: 400, side: "l", ly: 340 },
    { m: "lombar", x: 290, y: 440, side: "l", ly: 450 },
    { m: "posteriores", x: 250, y: 720, side: "l", ly: 700 },
    { m: "panturrilhas", x: 228, y: 920, side: "l", ly: 880 },
    { m: "trapezio", x: 345, y: 215, side: "r", ly: 160 },
    { m: "cardio", x: 325, y: 300, side: "r", ly: 255 },
    { m: "costas", x: 372, y: 390, side: "r", ly: 380 },
    { m: "gluteos", x: 355, y: 555, side: "r", ly: 530 },
  ],
};

/** Mapa do corpo para escolher um grupo muscular (frente e costas, rótulos tocáveis ligados ao músculo). */
export function BodyPicker({ counts, onPick }: { counts: Partial<Record<Muscle, number>>; onPick: (m: Muscle) => void }) {
  const [back, setBack] = useState(false);
  const [hot, setHot] = useState<Muscle | null>(null);
  const v = back ? BACK : FRONT;
  const spots = v.spots.filter((s) => counts[s.m]); // só grupos com exercícios
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <div className="relative mx-auto w-full max-w-sm select-none" style={{ aspectRatio: `${v.w} / ${v.h}` }}>
      <img key={v.src} src={v.src} alt="" draggable={false} width={v.w} height={v.h}
        className="absolute inset-0 size-full animate-in fade-in-0 duration-300 [filter:brightness(.55)_contrast(1.15)]" />
      <svg viewBox={`0 0 ${v.w} ${v.h}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        {spots.map((s) => {
          const edge = s.side === "l" ? 0 : v.w;
          const elbow = s.side === "l" ? Math.min(v.w * 0.2, s.x - 12) : Math.max(v.w * 0.8, s.x + 12);
          return <polyline key={s.m} points={`${edge},${s.ly} ${elbow},${s.ly} ${s.x},${s.y}`} fill="none" vectorEffect="non-scaling-stroke"
            strokeWidth={hot === s.m ? 2 : 1} className={cn("transition-colors", hot === s.m ? "stroke-primary" : "stroke-white/55")} />;
        })}
      </svg>
      {spots.map((s) => (
        <span key={`p${s.m}`} aria-hidden="true" onClick={() => onPick(s.m)}
          className="absolute flex size-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center"
          style={{ left: pct(s.x, v.w), top: pct(s.y, v.h) }}>
          <span className={cn("block size-2.5 border-[1.5px] transition-all", hot === s.m ? "scale-150 border-white bg-primary" : "border-white bg-white/20")} />
        </span>
      ))}
      {spots.map((s) => (
        <button key={s.m} type="button" onClick={() => onPick(s.m)}
          onPointerEnter={() => setHot(s.m)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(s.m)} onBlur={() => setHot(null)}
          className={cn("absolute flex min-h-11 flex-col justify-end pb-1 text-[13px] font-semibold leading-tight text-white [text-shadow:0_1px_3px_rgb(0_0_0/70%)]",
            s.side === "l" ? "left-0 items-start text-left" : "right-0 items-end text-right")}
          style={{ top: pct(s.ly, v.h), transform: "translateY(-100%)" }}>
          <span>{MUSCLE_LABEL[s.m]}</span>
          <span className="text-[11px] font-normal text-white/75">{counts[s.m]} exercício{counts[s.m] === 1 ? "" : "s"}</span>
        </button>
      ))}
      <p className="absolute left-0 top-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/85">{back ? "Costas" : "Frente"}</p>
      <button type="button" onClick={() => { setBack(!back); setHot(null); }}
        className="absolute bottom-1 right-0 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-float active:scale-95">
        <RefreshCw className="size-4" /> {back ? "Ver frente" : "Ver costas"}
      </button>
    </div>
  );
}
