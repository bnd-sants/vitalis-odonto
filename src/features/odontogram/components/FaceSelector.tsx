import type { ToothFDI, ToothFace } from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import { ALL_TOOTH_FACES, resolveFaceLabel } from "@/features/odontogram/lib/fdi";

interface FaceSelectorProps {
  toothFdi: ToothFDI;
  selectedFaces: readonly ToothFace[];
  disabled?: boolean;
  onToggleFace: (face: ToothFace) => void;
}

export function FaceSelector({
  toothFdi,
  selectedFaces,
  disabled = false,
  onToggleFace,
}: FaceSelectorProps) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-xs font-semibold text-text-strong">Faces do dente {toothFdi}</legend>
      <div className="flex flex-wrap gap-2">
        {ALL_TOOTH_FACES.map((face) => {
          const resolved = resolveFaceLabel(toothFdi, face);
          const isSelected = selectedFaces.includes(face);
          return (
            <button
              key={face}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onToggleFace(face)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-text-strong hover:bg-muted",
              )}
            >
              <span className="font-mono font-bold">{resolved.code}</span>{" "}
              <span>({resolved.fullName})</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
