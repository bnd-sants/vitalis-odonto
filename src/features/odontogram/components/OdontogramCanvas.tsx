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
    leftGroup: readonly ToothFDI[],
    rightGroup: readonly ToothFDI[],
  ) => {
    const fullRow = [...leftGroup, ...rightGroup];
    return (
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </div>
        <div
          data-arch-row
          className="flex flex-wrap items-center justify-center gap-1.5 rounded-lg border border-border/70 bg-muted/15 p-2.5"
        >
          <div className="flex flex-wrap justify-end gap-1">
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

          <div aria-hidden="true" className="mx-1 hidden h-16 w-px bg-border-strong/50 md:block" />

          <div className="flex flex-wrap justify-start gap-1">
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
            "Arcada Superior Permanente (Q1 | Q2)",
            UPPER_RIGHT_PERMANENT,
            UPPER_LEFT_PERMANENT,
          )}

        {showDeciduous &&
          renderArchRow(
            "Arcada Superior Decídua (Q5 | Q6)",
            UPPER_RIGHT_DECIDUOUS,
            UPPER_LEFT_DECIDUOUS,
          )}

        {showDeciduous &&
          renderArchRow(
            "Arcada Inferior Decídua (Q8 | Q7)",
            LOWER_RIGHT_DECIDUOUS,
            LOWER_LEFT_DECIDUOUS,
          )}

        {showPermanent &&
          renderArchRow(
            "Arcada Inferior Permanente (Q4 | Q3)",
            LOWER_RIGHT_PERMANENT,
            LOWER_LEFT_PERMANENT,
          )}
      </div>

      <OdontogramLegend />
    </div>
  );
}
