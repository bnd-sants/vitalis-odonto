import type { KeyboardEvent } from "react";
import type { ToothCondition, ToothFace } from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import {
  getToothFaceLayout,
  getToothMetadata,
  resolveFaceLabel,
} from "@/features/odontogram/lib/fdi";
import {
  ODONTOGRAM_VISUAL_META,
  type ToothVisualSummary,
} from "@/features/odontogram/lib/odontogram-rules";

interface ToothFDIProps {
  summary: ToothVisualSummary;
  selected: boolean;
  onSelect: () => void;
  onKeyNavigate?: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

function getFaceFill(
  states: readonly ToothCondition[] | undefined,
  toothFdi: string,
): { fill: string; stroke: string; patternUrl?: string } {
  if (!states || states.length === 0) {
    return { fill: "#ffffff", stroke: "#94a3b8" };
  }
  if (states.includes("cariado")) {
    return { fill: "#fee2e2", stroke: "#dc2626", patternUrl: `url(#caries-${toothFdi})` };
  }
  if (states.includes("restaurado")) {
    return { fill: "#dbeafe", stroke: "#2563eb", patternUrl: `url(#restored-${toothFdi})` };
  }
  if (states.includes("higido")) {
    return { fill: "#f0fdf4", stroke: "#16a34a" };
  }
  return { fill: "#ffffff", stroke: "#94a3b8" };
}

export function ToothFDI({ summary, selected, onSelect, onKeyNavigate }: ToothFDIProps) {
  const {
    toothFdi,
    wholeToothStates,
    faceStates,
    plannedFaces,
    plannedWholeTooth,
    hasPlannedOverlay,
  } = summary;
  const meta = getToothMetadata(toothFdi);
  const layout = getToothFaceLayout(toothFdi);

  const isAbsent = wholeToothStates.includes("ausente");
  const hasCanal = wholeToothStates.includes("canal_endodontia");
  const hasImplant = wholeToothStates.includes("implante");
  const isUpper = meta.arch === "superior";

  const renderFacePolygon = (face: ToothFace, points: string, labelX: number, labelY: number) => {
    const style = isAbsent
      ? { fill: "#f1f5f9", stroke: "#94a3b8" }
      : getFaceFill(faceStates[face], toothFdi);
    const isPlanned = plannedFaces.includes(face) || plannedWholeTooth;
    const label = resolveFaceLabel(toothFdi, face).code;

    return (
      <g key={face}>
        <polygon
          points={points}
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={1.3}
          data-face={face}
        />
        {style.patternUrl && (
          <polygon points={points} fill={style.patternUrl} opacity={0.5} pointerEvents="none" />
        )}
        {isPlanned && (
          <polygon
            points={points}
            fill={`url(#planned-${toothFdi})`}
            fillOpacity={0.35}
            stroke="#d97706"
            strokeWidth={1.6}
            strokeDasharray="3 2"
            pointerEvents="none"
          />
        )}
        <text
          x={labelX}
          y={labelY}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="7"
          fontWeight="600"
          fill="#334155"
          pointerEvents="none"
        >
          {label}
        </text>
      </g>
    );
  };

  // Crown positioned at bottom for upper arch (root up) or top for lower arch (root down)
  const crownYOffset = isUpper ? 22 : 4;
  const rootYStart = isUpper ? 22 : 52;
  const rootYEnd = isUpper ? 4 : 70;

  // Anatomical root count: 1 (anteriors/premolars), 2 (upper 1st premolar & lower molars), 3 (upper molars)
  const rootCount: 1 | 2 | 3 = (() => {
    if (meta.dentition === "decidua") {
      if (meta.numberInQuadrant <= 3) return 1;
      return isUpper ? 3 : 2;
    }
    if (meta.numberInQuadrant <= 3) return 1;
    if (meta.numberInQuadrant === 4) return isUpper ? 2 : 1;
    if (meta.numberInQuadrant === 5) return 1;
    return isUpper ? 3 : 2;
  })();

  const rootPathD =
    rootCount === 1
      ? `M22 ${rootYStart} L28 ${rootYEnd} L34 ${rootYStart}`
      : rootCount === 2
        ? `M18 ${rootYStart} L23 ${rootYEnd} L28 ${rootYStart} L33 ${rootYEnd} L38 ${rootYStart}`
        : `M14 ${rootYStart} L19 ${rootYEnd} L24 ${rootYStart} L28 ${rootYEnd} L32 ${rootYStart} L37 ${rootYEnd} L42 ${rootYStart}`;

  const canalLinesX = rootCount === 1 ? [28] : rootCount === 2 ? [23, 33] : [19, 28, 37];

  return (
    <button
      type="button"
      data-tooth-fdi={toothFdi}
      aria-pressed={selected}
      aria-label={summary.accessibleSummary}
      title={summary.accessibleSummary}
      onClick={onSelect}
      onKeyDown={onKeyNavigate}
      className={cn(
        "group flex w-[48px] shrink-0 flex-col items-center rounded-lg border px-1 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:w-[54px]",
        selected
          ? "border-primary bg-primary-50/70 shadow-xs"
          : "border-border bg-surface hover:border-primary/60 hover:bg-muted/30",
      )}
    >
      {isUpper && (
        <span className="text-[11px] font-bold leading-none text-text-strong">{toothFdi}</span>
      )}

      <svg
        width="46"
        height="60"
        viewBox="0 0 56 74"
        aria-hidden="true"
        className="my-0.5 h-auto w-full max-w-[46px] shrink-0 overflow-visible"
      >
        <defs>
          <pattern
            id={`caries-${toothFdi}`}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="5" stroke="#dc2626" strokeWidth="1.6" />
          </pattern>
          <pattern id={`restored-${toothFdi}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.2" fill="#1d4ed8" />
          </pattern>
          <pattern
            id={`planned-${toothFdi}`}
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <line x1="0" y1="0" x2="0" y2="5" stroke="#d97706" strokeWidth="1.5" />
          </pattern>
        </defs>

        {/* Raiz anatômica / Implante / Canal */}
        {!isAbsent && !hasImplant && (
          <path
            d={rootPathD}
            fill="#f8fafc"
            stroke={hasCanal ? "#7c3aed" : "#94a3b8"}
            strokeWidth={hasCanal ? 1.8 : 1.1}
          />
        )}

        {hasCanal && !isAbsent && (
          <g data-tooth-state="canal_endodontia">
            {canalLinesX.map((cx) => (
              <line
                key={cx}
                x1={cx}
                y1={rootYStart}
                x2={cx}
                y2={rootYEnd}
                stroke="#7c3aed"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            ))}
          </g>
        )}

        {hasImplant && !isAbsent && (
          <g data-tooth-state="implante">
            <polygon
              points={`22,${rootYStart} 34,${rootYStart} 31,${rootYEnd} 25,${rootYEnd}`}
              fill="#475569"
              stroke="#1e293b"
              strokeWidth="1"
            />
            <line
              x1="23"
              y1={(rootYStart + rootYEnd) / 2}
              x2="33"
              y2={(rootYStart + rootYEnd) / 2}
              stroke="#f8fafc"
              strokeWidth="1.2"
            />
          </g>
        )}

        {/* Coroa com 5 faces anatômicas (centro 18x18 dentro de 48x48) */}
        <g transform={`translate(4, ${crownYOffset})`}>
          {renderFacePolygon(layout.top, "0,0 48,0 36,12 12,12", 24, 6)}
          {renderFacePolygon(layout.bottom, "12,36 36,36 48,48 0,48", 24, 42)}
          {renderFacePolygon(layout.left, "0,0 12,12 12,36 0,48", 6, 24)}
          {renderFacePolygon(layout.right, "36,12 48,0 48,48 36,36", 42, 24)}
          {renderFacePolygon(layout.center, "12,12 36,12 36,36 12,36", 24, 24)}

          {isAbsent && (
            <g data-tooth-state="ausente">
              <line x1="3" y1="3" x2="45" y2="45" stroke="#475569" strokeWidth="3" />
              <line x1="45" y1="3" x2="3" y2="45" stroke="#475569" strokeWidth="3" />
            </g>
          )}

          {hasPlannedOverlay && (
            <rect
              x="-2"
              y="-2"
              width="52"
              height="52"
              rx="4"
              fill="none"
              stroke="#d97706"
              strokeWidth="2"
              strokeDasharray="4 2"
              data-tooth-overlay="procedimento_planejado"
            />
          )}
        </g>
      </svg>

      {!isUpper && (
        <span className="mt-0.5 text-[11px] font-bold leading-none text-text-strong">
          {toothFdi}
        </span>
      )}

      {/* Siglas textuais para não depender apenas de cor */}
      <div className="mt-1 flex min-h-[16px] flex-wrap justify-center gap-0.5">
        {summary.visualStates.map((st) => (
          <span
            key={st}
            className="rounded bg-muted px-1 py-0 text-[9px] font-semibold text-text-strong"
          >
            {ODONTOGRAM_VISUAL_META[st].shortCode}
          </span>
        ))}
      </div>
    </button>
  );
}
