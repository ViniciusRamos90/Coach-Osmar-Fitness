import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { MUSCLE_LABEL, type Muscle } from "@/lib/local/models";
import { cn } from "@/lib/utils";

// Silhueta autoral (viewBox 0 0 300 400; figura centralizada em x=150). Lado direito = espelho do esquerdo.
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${300 - Number(x)} ${y}`);
const both = (d: string) => `${d} ${mirror(d)}`;

const SILHOUETTE = [
  // tronco
  "M112 66 Q150 58 188 66 Q200 72 200 90 L196 132 Q184 152 176 192 L124 192 Q116 152 104 132 L100 90 Q100 72 112 66 Z",
  // braço + mão
  both("M102 72 Q90 78 90 100 L84 160 L80 214 Q80 228 86 230 Q92 228 92 214 L100 160 L108 110 Z"),
  // perna + pé
  both("M126 188 L150 192 L150 202 L148 290 L144 368 Q142 384 134 384 Q128 382 130 368 L128 290 Q120 240 126 188 Z"),
].join(" ");

type Region = { m: Muscle; d?: string; e?: [number, number, number, number, number?][]; anchor: [number, number]; side: "l" | "r"; y: number };

const FRONT: Region[] = [
  { m: "ombros", e: [[114, 80, 13, 12], [186, 80, 13, 12]], anchor: [110, 80], side: "l", y: 70 },
  { m: "biceps", e: [[104, 114, 7, 20, 12], [196, 114, 7, 20, -12]], anchor: [102, 116], side: "l", y: 124 },
  { m: "quadriceps", d: both("M130 202 Q124 244 134 284 L146 284 Q150 244 148 204 Z"), anchor: [136, 240], side: "l", y: 240 },
  { m: "peito", d: both("M150 78 L124 80 Q120 102 130 112 Q142 116 150 110 Z"), anchor: [168, 96], side: "r", y: 88 },
  { m: "abdomen", d: "M137 118 Q150 114 163 118 L161 182 Q150 188 139 182 Z", anchor: [158, 150], side: "r", y: 156 },
];
const BACK: Region[] = [
  { m: "triceps", e: [[104, 114, 7, 20, 12], [196, 114, 7, 20, -12]], anchor: [102, 116], side: "l", y: 104 },
  { m: "gluteos", e: [[138, 204, 13, 14], [162, 204, 13, 14]], anchor: [132, 204], side: "l", y: 196 },
  { m: "posteriores", d: both("M130 222 Q126 254 134 286 L146 286 Q150 254 148 222 Z"), anchor: [136, 256], side: "l", y: 262 },
  { m: "ombros", e: [[114, 80, 13, 12], [186, 80, 13, 12]], anchor: [190, 80], side: "r", y: 62 },
  { m: "costas", d: "M124 78 L176 78 L170 150 Q150 164 130 150 Z", anchor: [164, 116], side: "r", y: 122 },
  { m: "panturrilhas", e: [[136, 322, 8, 24], [164, 322, 8, 24]], anchor: [168, 322], side: "r", y: 312 },
];

/** Mapa do corpo para escolher um grupo muscular (frente e costas, com rótulos tocáveis). */
export function BodyPicker({ counts, onPick }: { counts: Partial<Record<Muscle, number>>; onPick: (m: Muscle) => void }) {
  const [back, setBack] = useState(false);
  const regions = back ? BACK : FRONT;
  return (
    <div className="relative mx-auto aspect-[3/4] w-full max-w-sm">
      <svg viewBox="0 0 300 400" className="absolute inset-0 size-full" aria-hidden="true">
        <ellipse cx="150" cy="32" rx="18" ry="22" className="fill-[#d5d8e2]" />
        <rect x="141" y="50" width="18" height="14" className="fill-[#d5d8e2]" />
        <path d={SILHOUETTE} className="fill-[#d5d8e2]" />
        {regions.map((r) => (
          <g key={r.m} className="cursor-pointer fill-[#b9bdcc] transition-colors hover:fill-primary" onClick={() => onPick(r.m)}>
            {r.d && <path d={r.d} />}
            {r.e?.map(([cx, cy, rx, ry, rot], i) => <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined} />)}
          </g>
        ))}
        {regions.map((r) => {
          const x = r.side === "l" ? 70 : 230;
          return (
            <g key={`l${r.m}`} className="stroke-brand/40" fill="none" strokeWidth="1">
              <polyline points={`${r.side === "l" ? 4 : 296},${r.y + 12} ${x},${r.y + 12} ${r.anchor[0]},${r.anchor[1]}`} />
              <circle cx={r.anchor[0]} cy={r.anchor[1]} r="3" className="fill-white stroke-brand" />
            </g>
          );
        })}
      </svg>
      {regions.map((r) => (
        <button key={r.m} type="button" onClick={() => onPick(r.m)}
          className={cn("absolute flex min-h-11 flex-col justify-end pb-[3px] text-sm font-semibold text-brand", r.side === "l" ? "left-0 items-start" : "right-0 items-end")}
          style={{ top: `${((r.y + 12) / 400) * 100}%`, transform: "translateY(-100%)" }}
          aria-label={`${MUSCLE_LABEL[r.m]}: ${counts[r.m] ?? 0} exercícios`}>
          <span>{MUSCLE_LABEL[r.m]}</span>
          <span className="text-[11px] font-normal text-muted-foreground">{counts[r.m] ?? 0} exercícios</span>
        </button>
      ))}
      <button type="button" onClick={() => setBack(!back)}
        className="absolute bottom-2 right-0 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground shadow-card">
        <RefreshCw className="size-4" /> {back ? "Ver frente" : "Ver costas"}
      </button>
      <p className="absolute bottom-3 left-0 text-xs font-medium text-muted-foreground">{back ? "Costas" : "Frente"}</p>
    </div>
  );
}
