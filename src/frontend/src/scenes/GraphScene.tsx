// AI attribution: written with Claude Code (Anthropic).
import { useEffect, useId, useRef, useState } from "react";
import { Tex } from "../components/Tex";
import type { GraphScene as Scene } from "../lesson/types";
import { FUNCTIONS, formatNumber, sample, snap, type Point } from "../math/functions";

const W = 480;
const H = 360;
const PAD = 36;
const TWEEN_MS = 450;

interface Props {
  scene: Scene;
  /** Current parameter value, owned by the lesson flow (steps set it; so does the slider). */
  value: number;
  /** Called with the new value when the learner moves the slider. */
  onChange: (value: number) => void;
}

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function describe(a: number, ref: number | null | undefined): string {
  if (a === 0) return "a = 0, so every output is 0: the graph flattens into the line y = 0.";
  const dir = a > 0 ? "Opens upward" : "Opens downward";
  if (ref == null) return `${dir}.`;
  const width =
    Math.abs(a) > Math.abs(ref) ? "narrower than" : Math.abs(a) < Math.abs(ref) ? "wider than" : "the same width as";
  return `${dir}, ${width} the reference curve.`;
}

export function GraphScene({ scene, value: target, onChange }: Props) {
  const { parameter: p, xRange, yRange, referenceValue } = scene;
  // `value` is what's drawn; it eases toward `target` when a step changes it,
  // and jumps straight there when the learner drags the slider.
  const [value, setValue] = useState(target);
  const valueRef = useRef(value);
  valueRef.current = value;
  const fromSlider = useRef(false);
  const frame = useRef<number | null>(null);
  const clipId = `clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const cancelTween = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  useEffect(() => {
    const from = valueRef.current;
    if (from === target) return;
    if (fromSlider.current || prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      fromSlider.current = false;
      setValue(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - (1 - t) ** 3;
      setValue(t < 1 ? from + (target - from) * eased : target);
      frame.current = t < 1 ? requestAnimationFrame(tick) : null;
    };
    frame.current = requestAnimationFrame(tick);
    return cancelTween;
  }, [target]);

  const [x0, x1] = xRange;
  const [y0, y1] = yRange;
  const sx = (x: number) => PAD + ((x - x0) / (x1 - x0)) * (W - 2 * PAD);
  const sy = (y: number) => H - PAD - ((y - y0) / (y1 - y0)) * (H - 2 * PAD);
  const toPath = (pts: Point[]) =>
    pts.map((pt, i) => `${i ? "L" : "M"}${sx(pt.x).toFixed(1)} ${sy(pt.y).toFixed(1)}`).join(" ");

  const fn = FUNCTIONS[scene.function];
  const curve = (v: number) => toPath(sample((x) => fn.evaluate(x, { [p.name]: v }), x0, x1));

  const xTicks = range(Math.ceil(x0), Math.floor(x1), 1);
  const yTicks = range(Math.ceil(y0 / 2) * 2, Math.floor(y1 / 2) * 2, 2);
  const shown = snap(value, p.step);
  const markerY = fn.evaluate(1, { [p.name]: value });
  const showMarker = x0 <= 1 && 1 <= x1 && y0 <= markerY && markerY <= y1;
  const sliderId = `${clipId}-slider`;

  return (
    <div className="graph-scene">
      <svg
        className="graph"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Graph of ${fn.spoken(shown)}. ${describe(shown, referenceValue)}`}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} />
          </clipPath>
        </defs>
        <g className="grid">
          {xTicks.map((x) => (
            <line key={`gx${x}`} x1={sx(x)} x2={sx(x)} y1={sy(y0)} y2={sy(y1)} />
          ))}
          {yTicks.map((y) => (
            <line key={`gy${y}`} x1={sx(x0)} x2={sx(x1)} y1={sy(y)} y2={sy(y)} />
          ))}
        </g>
        <g className="axes">
          <line x1={sx(x0)} x2={sx(x1)} y1={sy(0)} y2={sy(0)} />
          <line x1={sx(0)} x2={sx(0)} y1={sy(y0)} y2={sy(y1)} />
          <text x={sx(x1) + 6} y={sy(0) + 4}>x</text>
          <text x={sx(0) - 4} y={sy(y1) - 10} textAnchor="middle">y</text>
          {xTicks
            .filter((x) => x !== 0 && x % 2 === 0)
            .map((x) => (
              <text key={`tx${x}`} x={sx(x)} y={sy(0) + 16} textAnchor="middle">{x}</text>
            ))}
          {yTicks
            .filter((y) => y !== 0)
            .map((y) => (
              <text key={`ty${y}`} x={sx(0) - 6} y={sy(y) + 4} textAnchor="end">{y}</text>
            ))}
        </g>
        <g clipPath={`url(#${clipId})`}>
          {referenceValue != null && <path className="curve reference" d={curve(referenceValue)} />}
          <path className="curve main" d={curve(value)} />
          {showMarker && (
            <>
              <line className="marker-guide" x1={sx(1)} x2={sx(1)} y1={sy(0)} y2={sy(markerY)} />
              <circle className="marker" cx={sx(1)} cy={sy(markerY)} r={5} />
              {/* Inside the bowl, away from the x-axis: up-left of the point when a ≥ 0,
                  down-left when a < 0. Haloed in the plate colour so it never sits on a stroke. */}
              <text
                className="marker-label"
                x={sx(1) - 10}
                y={sy(markerY) + (markerY >= 0 ? -9 : 19)}
                textAnchor="end"
              >
                (1, {formatNumber(shown)})
              </text>
            </>
          )}
        </g>
      </svg>

      <div className="graph-side">
        <ul className="legend" aria-label="Legend">
          <li>
            <span className="swatch main" aria-hidden="true" />
            <Tex latex={fn.equation(shown)} />
            {shown === referenceValue && <span className="muted">(same as reference)</span>}
          </li>
          {referenceValue != null && shown !== referenceValue && (
            <li>
              <span className="swatch reference" aria-hidden="true" />
              <Tex latex={fn.equation(referenceValue)} />
              <span className="muted">(reference)</span>
            </li>
          )}
        </ul>

        <div className="slider">
          <label htmlFor={sliderId}>{p.label}</label>
          <div className="slider-row">
            <span className="muted" aria-hidden="true">{p.min}</span>
            <input
              id={sliderId}
              type="range"
              min={p.min}
              max={p.max}
              step={p.step}
              value={shown}
              aria-valuetext={`${p.name} = ${formatNumber(shown)}`}
              onChange={(e) => {
                cancelTween();
                const next = snap(Number(e.target.value), p.step);
                fromSlider.current = true;
                setValue(next);
                onChange(next);
              }}
            />
            <span className="muted" aria-hidden="true">{p.max}</span>
          </div>
          <output htmlFor={sliderId} className="slider-value">
            {p.name} = {formatNumber(shown)}
          </output>
        </div>

        <p className="readout" aria-live="polite">
          {describe(shown, referenceValue)}
        </p>
      </div>
    </div>
  );
}

function range(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to; v += step) out.push(v);
  return out;
}
