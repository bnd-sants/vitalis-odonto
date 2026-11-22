import type { OdontogramVisualState } from "@/shared/types/domain";
import { ODONTOGRAM_VISUAL_META } from "@/features/odontogram/lib/odontogram-rules";

const LEGEND_ORDER: readonly OdontogramVisualState[] = [
  "higido",
  "cariado",
  "restaurado",
  "ausente",
  "canal_endodontia",
  "implante",
  "procedimento_planejado",
];

function LegendSwatch({ state }: { state: OdontogramVisualState }) {
  const patternId = `legend-pat-${state}`;
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <defs>
        <pattern
          id={patternId}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="5"
            stroke={
              state === "cariado" ? "#dc2626" : state === "restaurado" ? "#2563eb" : "#d97706"
            }
            strokeWidth="1.5"
          />
        </pattern>
      </defs>

      {state === "higido" && (
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="4"
          fill="#ffffff"
          stroke="#64748b"
          strokeWidth="1.5"
        />
      )}
      {state === "cariado" && (
        <>
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill="#fee2e2"
            stroke="#dc2626"
            strokeWidth="1.5"
          />
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill={`url(#${patternId})`}
            opacity="0.55"
          />
        </>
      )}
      {state === "restaurado" && (
        <>
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill="#dbeafe"
            stroke="#2563eb"
            strokeWidth="1.5"
          />
          <circle cx="8" cy="8" r="1.5" fill="#1d4ed8" />
          <circle cx="16" cy="16" r="1.5" fill="#1d4ed8" />
          <circle cx="16" cy="8" r="1.5" fill="#1d4ed8" />
          <circle cx="8" cy="16" r="1.5" fill="#1d4ed8" />
        </>
      )}
      {state === "ausente" && (
        <>
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill="#f1f5f9"
            stroke="#64748b"
            strokeWidth="1.5"
          />
          <line x1="5" y1="5" x2="19" y2="19" stroke="#475569" strokeWidth="2.2" />
          <line x1="19" y1="5" x2="5" y2="19" stroke="#475569" strokeWidth="2.2" />
        </>
      )}
      {state === "canal_endodontia" && (
        <>
          <rect
            x="4"
            y="2"
            width="16"
            height="10"
            rx="3"
            fill="#f5f3ff"
            stroke="#7c3aed"
            strokeWidth="1.5"
          />
          <path
            d="M9 12 L10 22 M15 12 L14 22"
            stroke="#7c3aed"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </>
      )}
      {state === "implante" && (
        <>
          <rect
            x="5"
            y="2"
            width="14"
            height="8"
            rx="2"
            fill="#e2e8f0"
            stroke="#334155"
            strokeWidth="1.5"
          />
          <path d="M9 11 L15 11 L13 22 L11 22 Z" fill="#475569" />
          <line x1="8" y1="14" x2="16" y2="14" stroke="#f8fafc" strokeWidth="1.2" />
          <line x1="9" y1="18" x2="15" y2="18" stroke="#f8fafc" strokeWidth="1.2" />
        </>
      )}
      {state === "procedimento_planejado" && (
        <>
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill="#fef3c7"
            fillOpacity="0.4"
            stroke="#d97706"
            strokeWidth="2"
            strokeDasharray="4 2"
          />
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="4"
            fill={`url(#${patternId})`}
            opacity="0.35"
          />
        </>
      )}
    </svg>
  );
}

export function OdontogramLegend() {
  return (
    <section
      aria-label="Legenda do odontograma"
      className="rounded-xl border border-border bg-muted/20 p-3.5"
    >
      <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Legenda visual (cor + padrão + sigla)
      </h3>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {LEGEND_ORDER.map((state) => {
          const meta = ODONTOGRAM_VISUAL_META[state];
          return (
            <li
              key={state}
              className="flex items-center gap-2 rounded-md border border-border/70 bg-surface px-2.5 py-1.5 text-xs"
            >
              <LegendSwatch state={state} />
              <div className="min-w-0">
                <span className="font-semibold text-text-strong">
                  {meta.label}{" "}
                  <span className="font-mono text-[10px] text-muted-foreground">
                    [{meta.shortCode}]
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
