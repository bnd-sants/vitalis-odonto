import { useEffect, useState } from "react";
import {
  Contrast,
  Download,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { PatientImage } from "@/shared/types/domain";
import { formatISODateTimeBR, formatLocalDateBR } from "@/shared/lib/date";
import { PATIENT_IMAGE_CATEGORY_LABELS } from "@/features/imaging/schemas/imaging.schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface ImageLightboxDialogProps {
  image: PatientImage | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImageLightboxDialog({ image, open, onOpenChange }: ImageLightboxDialogProps) {
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [inverted, setInverted] = useState(false);

  useEffect(() => {
    if (open) {
      setZoom(100);
      setRotation(0);
      setBrightness(100);
      setContrast(100);
      setInverted(false);
    }
  }, [open, image?.id]);

  if (!image) {
    return null;
  }

  const handleReset = () => {
    setZoom(100);
    setRotation(0);
    setBrightness(100);
    setContrast(100);
    setInverted(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>{image.title}</span>
            <Badge variant="secondary">{PATIENT_IMAGE_CATEGORY_LABELS[image.category]}</Badge>
            {image.tooth_fdi && <Badge variant="outline">Dente {image.tooth_fdi}</Badge>}
            {!image.active && <Badge variant="destructive">Arquivada</Badge>}
          </DialogTitle>
          <DialogDescription>
            Exame realizado em {formatLocalDateBR(image.exam_date)} · {image.file_name} (
            {formatFileSize(image.size_bytes)})
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setZoom((z) => Math.max(50, z - 25))}
                aria-label="Reduzir zoom"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </Button>
              <span
                className="min-w-[3.5rem] text-center font-mono text-xs font-medium text-text-strong"
                aria-label="Nível de zoom"
              >
                {zoom}%
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setZoom((z) => Math.min(300, z + 25))}
                aria-label="Aumentar zoom"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="Girar 90 graus"
              >
                <RotateCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {rotation}°
              </Button>

              <Button
                type="button"
                variant={inverted ? "default" : "outline"}
                size="sm"
                onClick={() => setInverted((prev) => !prev)}
                aria-pressed={inverted}
              >
                <Contrast className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Negatoscópio
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
                <Undo2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Resetar ajustes
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={image.data_url} download={image.file_name}>
                  <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Baixar
                </a>
              </Button>
            </div>
          </div>

          <div className="grid gap-4 rounded-lg border border-border bg-surface p-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="imaging-brightness" className="flex items-center gap-1.5 text-xs">
                <Sun className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Brilho ({brightness}%)
              </Label>
              <input
                id="imaging-brightness"
                type="range"
                min={50}
                max={180}
                step={5}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="imaging-contrast" className="flex items-center gap-1.5 text-xs">
                <SlidersHorizontal
                  className="h-3.5 w-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
                Contraste ({contrast}%)
              </Label>
              <input
                id="imaging-contrast"
                type="range"
                min={50}
                max={200}
                step={5}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
          </div>

          <div className="flex max-h-[55vh] min-h-[260px] items-center justify-center overflow-auto rounded-xl border border-border bg-slate-950 p-4">
            <img
              src={image.data_url}
              alt={image.title}
              className="max-h-[48vh] max-w-full rounded object-contain transition-transform duration-200"
              style={{
                transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                filter: `brightness(${brightness}%) contrast(${contrast}%) ${inverted ? "invert(1)" : ""}`,
              }}
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
            {image.notes && (
              <p className="text-sm text-text-strong">
                <strong className="font-semibold">Laudo / Observações:</strong> {image.notes}
              </p>
            )}
            <p>Registrado em {formatISODateTimeBR(image.created_at)}</p>
            {!image.active && image.archive_reason && (
              <p className="text-destructive">
                Arquivado em {image.archived_at ? formatISODateTimeBR(image.archived_at) : ""} ·
                Motivo: {image.archive_reason}
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
