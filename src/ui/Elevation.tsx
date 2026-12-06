import type { ConceptResult } from "../analysis";

const FILL: Record<string, string> = {
  podium: "fill-teal-800",
  tower: "fill-teal-600",
  slab: "fill-teal-700",
  ring: "fill-teal-500",
};

/** Side section of the massing: one bar per floor, width = plate area ÷ land area, shared height scale. */
export function Elevation({ c, L, maxH, className = "", grid = false }: { c: ConceptResult; L: number; maxH: number; className?: string; grid?: boolean }) {
  const W = 100;
  const H = 60;
  const k = c.concept;
  const brief = k.kind === "brief";
  const sy = H / Math.max(maxH, 1);
  return (
    <svg viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="none" className={className} aria-hidden>
      {grid &&
        [0.25, 0.5, 0.75].map((g) => <line key={g} x1={0} x2={W} y1={H - g * H} y2={H - g * H} className="stroke-zinc-900/[0.06]" strokeWidth={0.4} vectorEffect="non-scaling-stroke" />)}
      {k.floors.map((f) => {
        const w = Math.min(1, f.area / L) * W;
        const fh = (f.z1 - f.z0) * sy;
        const gap = fh > 2.2 ? 0.5 : 0;
        return <rect key={f.k} x={(W - w) / 2} width={w} y={H - f.z1 * sy} height={Math.max(0.3, fh - gap)} className={brief ? (f.part === "podium" ? "fill-amber-600" : "fill-amber-500") : FILL[f.part]} />;
      })}
      <rect x={0} y={H} width={W} height={2} className="fill-zinc-300" />
    </svg>
  );
}
