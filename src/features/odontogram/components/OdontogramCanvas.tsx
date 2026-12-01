import type { KeyboardEvent } from "react";
import type { OdontogramRecord, ToothFDI } from "@/shared/types/domain";
import {
  LOWER_LEFT_DECIDUOUS,
  LOWER_LEFT_PERMANENT,
  LOWER_RIGHT_DECIDUOUS,
  LOWER_RIGHT_PERMANENT,
  UPPER_LEFT_DECIDUOUS,
  UPPER_LEFT_PERMANENT,
  UPPER_RIGHT_DECIDUOUS,
  UPPER_RIGHT_PERMANENT,
  type DentitionMode,
} from "@/features/odontogram/lib/fdi";
import {
  resolveToothVisualSummary,
  type PlannedOverlayTarget,
} from "@/features/odontogram/lib/odontogram-rules";
import { ToothFDI as ToothFDIComponent } from "@/features/odontogram/components/ToothFDI";
import { OdontogramLegend } from "@/features/odontogram/components/OdontogramLegend";
import { Button } from "@/components/ui/button";

interface OdontogramCanvasProps {
  dentition: DentitionMode;
  onDentitionChange: (mode: DentitionMode) => void;
  selectedTooth: ToothFDI;
  onSelectTooth: (toothFdi: ToothFDI) => void;
  records: readonly OdontogramRecord[];
  preliminaryPlanItems: readonly PlannedOverlayTarget[];
}

export function OdontogramCanvas({
  dentition,
  onDentitionChange,
  selectedTooth,
  onSelectTooth,
  records,
  preliminaryPlanItems,
}: OdontogramCanvasProps) {
  const showPermanent = dentition === "permanente" || dentition === "mista";
  const showDeciduous = dentition === "decidua" || dentition === "mista";

  const handleRowKeyDown = (rowTeeth: readonly ToothFDI[], index: number) => {
    return (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
        return;
      }
      event.preventDefault();
      const nextIndex =
        event.key === "ArrowRight"
          ? Math.min(rowTeeth.length - 1, index + 1)
          : Math.max(0, index - 1);
      const nextTooth = rowTeeth[nextIndex];
      onSelectTooth(nextTooth);
      const targetBtn = event.currentTarget
        .closest("[data-arch-row]")
        ?.querySelector<HTMLButtonElement>(`[data-tooth-fdi="${nextTooth}"]`);
      targetBtn?.focus();
    };
  };

  const renderArchRow = (
    title: string,
    leftLabel: string,
    rightLabel: string,
    leftGroup: readonly ToothFDI[],
    rightGroup: readonly ToothFDI[],
  ) => {
    const fullRow = [...leftGroup, ...rightGroup];
    const minRowWidthClass = leftGroup.length > 5 ? "min-w-[820px]" : "min-w-[540px]";
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{leftLabel}</span>
          <span className="text-text-strong/80">{title}</span>
          <span>{rightLabel}</span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border/70 bg-muted/15 p-2.5">
          <div
            data-arch-row
            className={`mx-auto flex w-full ${minRowWidthClass} flex-nowrap items-stretch justify-center gap-2`}
          >
            <div className="flex flex-1 flex-nowrap justify-end gap-1">
              {leftGroup.map((code, idx) => (
                <ToothFDIComponent
                  key={code}
                  summary={resolveToothVisualSummary(code, records, preliminaryPlanItems)}
                  selected={selectedTooth === code}
                  onSelect={() => onSelectTooth(code)}
                  onKeyNavigate={handleRowKeyDown(fullRow, idx)}
                />
              ))}
            </div>

            <div
              aria-hidden="true"
              title="Linha média"
              className="mx-0.5 w-0.5 shrink-0 self-stretch rounded-full bg-primary/30"
            />

            <div className="flex flex-1 flex-nowrap justify-start gap-1">
              {rightGroup.map((code, idx) => (
                <ToothFDIComponent
                  key={code}
                  summary={resolveToothVisualSummary(code, records, preliminaryPlanItems)}
                  selected={selectedTooth === code}
                  onSelect={() => onSelectTooth(code)}
                  onKeyNavigate={handleRowKeyDown(fullRow, leftGroup.length + idx)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-text-strong">
            Odontograma Interativo (FDI)
          </h2>
          <p className="text-xs text-muted-foreground">
            Use Tab ou as setas ←/→ para navegar pelos dentes e inspecionar faces e histórico.
          </p>
        </div>

        <div
          role="group"
          aria-label="Seleção de dentição"
          className="inline-flex rounded-lg border border-border bg-surface p-0.5"
        >
          {(
            [
              { id: "permanente", label: "Permanente" },
              { id: "decidua", label: "Decídua" },
              { id: "mista", label: "Mista" },
            ] as const
          ).map((mode) => (
            <Button
              key={mode.id}
              type="button"
              size="sm"
              variant={dentition === mode.id ? "default" : "ghost"}
              aria-pressed={dentition === mode.id}
              onClick={() => onDentitionChange(mode.id)}
            >
              {mode.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-xs">
        {showPermanent &&
          renderArchRow(
            "Arcada Superior Permanente",
            "Q1 · Sup. Direito (18–11)",
            "Q2 · Sup. Esquerdo (21–28)",
            UPPER_RIGHT_PERMANENT,
            UPPER_LEFT_PERMANENT,
          )}

        {showDeciduous &&
          renderArchRow(
            "Arcada Superior Decídua",
            "Q5 · Sup. Direito (55–51)",
            "Q6 · Sup. Esquerdo (61–65)",
            UPPER_RIGHT_DECIDUOUS,
            UPPER_LEFT_DECIDUOUS,
          )}

        {showDeciduous &&
          renderArchRow(
            "Arcada Inferior Decídua",
            "Q8 · Inf. Direito (85–81)",
            "Q7 · Inf. Esquerdo (71–75)",
            LOWER_RIGHT_DECIDUOUS,
            LOWER_LEFT_DECIDUOUS,
          )}

        {showPermanent &&
          renderArchRow(
            "Arcada Inferior Permanente",
            "Q4 · Inf. Direito (48–41)",
            "Q3 · Inf. Esquerdo (31–38)",
            LOWER_RIGHT_PERMANENT,
            LOWER_LEFT_PERMANENT,
          )}
      </div>

      <OdontogramLegend />
    </div>
  );
}
