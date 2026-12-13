import { arcPath, clamp01, polar, tickAngles } from "@/lib/dashboard/chart-geometry";
import { VIZ } from "../chart-theme";

interface MinuteTrackProps {
  cx: number;
  cy: number;
  /** Inner radius of a minor tick; major ticks start further in. */
  r: number;
  /** Tick length (minor). Major ticks are `majorBoost` longer. */
  len: number;
  majorBoost?: number;
  startDeg?: number;
  sweepDeg?: number;
  /** Number of divisions. On a closed circle the last tick is skipped (it sits on the first). */
  divisions?: number;
  majorEvery?: number;
}

/** The fine tick ring printed round a watch dial: minor ticks, with a longer tick every `majorEvery`. */
export function MinuteTrack({
  cx,
  cy,
  r,
  len,
  majorBoost = 3,
  startDeg = 0,
  sweepDeg = 360,
  divisions = 60,
  majorEvery = 5,
}: MinuteTrackProps) {
  const closed = sweepDeg >= 360;
  return (
    <g aria-hidden="true">
      {tickAngles(startDeg, sweepDeg, divisions, { closed }).map((deg, i) => {
        const major = i % majorEvery === 0;
        const [x0, y0] = polar(cx, cy, major ? r - majorBoost : r, deg);
        const [x1, y1] = polar(cx, cy, r + len, deg);
        return (
          <line
            key={i}
            x1={x0}
            y1={y0}
            x2={x1}
            y2={y1}
            stroke={major ? VIZ.tickMajor : VIZ.tickMinor}
            strokeWidth={major ? 1.2 : 0.8}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

interface ShareDialProps {
  /** Share 0..1: the arc sweeps clockwise from 12 o'clock; a full turn = 100%. */
  value: number;
  /** Rendered size in px (the dial never scales with the card, so its text stays crisp). */
  size: number;
  color?: string;
  /** Minute track and centre value: off for the tiny KPI dials. */
  detailed?: boolean;
  centre?: string;
  className?: string;
}

/** One sub-dial: a share of 100% as an arc on a watch-style minute track. */
export function ShareDial({ value, size, color = VIZ.s1, detailed = true, centre, className }: ShareDialProps) {
  const v = clamp01(value);
  const ringR = detailed ? 36 : 38;
  const stroke = detailed ? 6 : 12;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={className} focusable="false">
      {detailed ? <MinuteTrack cx={50} cy={50} r={44} len={4.5} majorBoost={3} /> : null}
      <circle cx={50} cy={50} r={ringR} fill="none" stroke={VIZ.track} strokeWidth={stroke} />
      {v > 0 ? (
        <path
          d={arcPath(50, 50, ringR, 0, Math.max(v * 360, 1.5))}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap={v >= 1 ? "butt" : "round"}
          className="animate-dash-fade"
        />
      ) : null}
      {detailed && centre ? (
        <text x={50} y={55} textAnchor="middle" fontSize={15} fontWeight={600} fill={VIZ.fg} className="num">
          {centre}
        </text>
      ) : null}
    </svg>
  );
}
