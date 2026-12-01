import { useMemo, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useOutletContext } from "react-router-dom";
import { Archive, Eye, ImagePlus, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import type { Patient, PatientImage, PatientImageCategory } from "@/shared/types/domain";
import { formatLocalDateBR, getTodayLocalDate } from "@/shared/lib/date";
import {
  ALLOWED_PATIENT_IMAGE_MIMES,
  MAX_PATIENT_IMAGE_BYTES,
  PATIENT_IMAGE_CATEGORIES,
  PATIENT_IMAGE_CATEGORY_LABELS,
} from "@/features/imaging/schemas/imaging.schema";
import {
  useArchivePatientImageMutation,
  useCreatePatientImageMutation,
  usePatientImagesQuery,
} from "@/features/imaging/hooks/use-imaging";
import { ImageLightboxDialog } from "@/features/imaging/components/ImageLightboxDialog";
import { EmptyState } from "@/shared/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface StagedImageFile {
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_url: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Não foi possível ler o arquivo de imagem."));
      }
    };
    reader.onerror = () => reject(new Error("Erro ao ler o arquivo selecionado."));
    reader.readAsDataURL(file);
  });
}

function stripExtension(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

export function PatientImagingPage() {
  const { patient } = useOutletContext<{ patient: Patient }>();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<PatientImageCategory | "all">("all");
  const [searchTerm, setSearchTerm] = useState("");

  const { data: images = [], isLoading } = usePatientImagesQuery(patient.id, includeArchived);
  const createMutation = useCreatePatientImageMutation(patient.id);
  const archiveMutation = useArchivePatientImageMutation(patient.id);

  // Upload form state
  const [category, setCategory] = useState<PatientImageCategory>("radiografia_periapical");
  const [title, setTitle] = useState("");
  const [examDate, setExamDate] = useState(() => getTodayLocalDate());
  const [toothFdi, setToothFdi] = useState("");
  const [notes, setNotes] = useState("");
  const [stagedFile, setStagedFile] = useState<StagedImageFile | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Lightbox & archive dialog state
  const [inspectedImage, setInspectedImage] = useState<PatientImage | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<PatientImage | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const filteredImages = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return images.filter((img) => {
      if (categoryFilter !== "all" && img.category !== categoryFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      const haystack = `${img.title} ${img.tooth_fdi ?? ""} ${img.notes ?? ""}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [images, categoryFilter, searchTerm]);

  const handleStageFile = async (file: File) => {
    setFormError(null);
    const mime = file.type.toLowerCase();
    if (!(ALLOWED_PATIENT_IMAGE_MIMES as readonly string[]).includes(mime)) {
      setFormError("Formato não suportado. Selecione PNG, JPG, WEBP ou SVG.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_PATIENT_IMAGE_BYTES) {
      setFormError("A imagem deve ter entre 1 byte e 8 MB.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setStagedFile({
        file_name: file.name,
        mime_type: mime,
        size_bytes: file.size,
        data_url: dataUrl,
      });
      if (!title.trim()) {
        setTitle(stripExtension(file.name) || "Exame odontológico");
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao preparar a imagem.");
    }
  };

  const handleFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      await handleStageFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await handleStageFile(file);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!stagedFile) {
      setFormError("Selecione uma imagem clínica (radiografia ou foto) para anexar.");
      return;
    }

    try {
      await createMutation.mutateAsync({
        category,
        title,
        exam_date: examDate,
        tooth_fdi: toothFdi,
        notes,
        file_name: stagedFile.file_name,
        mime_type: stagedFile.mime_type,
        size_bytes: stagedFile.size_bytes,
        data_url: stagedFile.data_url,
      });

      toast.success("Exame de imagem anexado ao prontuário.");
      setTitle("");
      setToothFdi("");
      setNotes("");
      setStagedFile(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível salvar a imagem.";
      setFormError(message);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setArchiveError(null);
    try {
      await archiveMutation.mutateAsync({
        imageId: archiveTarget.id,
        input: { reason: archiveReason },
      });
      toast.success("Exame arquivado preservando o histórico clínico.");
      setArchiveTarget(null);
      setArchiveReason("");
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : "Não foi possível arquivar.");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ImagePlus className="h-4 w-4 text-primary" aria-hidden="true" />
            Anexar Exame ou Foto Clínica
          </CardTitle>
          <CardDescription>
            Armazene radiografias, tomografias e fotografias intraorais vinculadas ao prontuário e
            ao dente FDI. Em modo DEMO, os arquivos permanecem em memória nesta sessão.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                dragActive ? "border-primary bg-primary-50/60" : "border-border bg-muted/20"
              }`}
            >
              <Upload className="mb-2 h-6 w-6 text-primary" aria-hidden="true" />
              <p className="text-sm font-medium text-text-strong">
                {stagedFile
                  ? `Arquivo selecionado: ${stagedFile.file_name}`
                  : "Arraste a radiografia ou foto aqui, ou selecione do computador"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Formatos aceitos: PNG, JPG, WEBP ou SVG (máx. 8 MB)
              </p>
              <Label
                htmlFor="imaging-file-input"
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-strong shadow-xs hover:bg-muted"
              >
                Escolher imagem
              </Label>
              <input
                id="imaging-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileInputChange}
                className="sr-only"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="imaging-category">Categoria</Label>
                <Select
                  value={category}
                  onValueChange={(val) => setCategory(val as PatientImageCategory)}
                >
                  <SelectTrigger id="imaging-category" aria-label="Categoria do exame">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PATIENT_IMAGE_CATEGORIES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {PATIENT_IMAGE_CATEGORY_LABELS[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="imaging-title">Título do exame</Label>
                <Input
                  id="imaging-title"
                  placeholder="Ex.: Periapical molar 26 pré-endodontia"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="imaging-date">Data do exame</Label>
                <Input
                  id="imaging-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="imaging-tooth">Dente FDI (opcional)</Label>
                <Input
                  id="imaging-tooth"
                  placeholder="Ex.: 26"
                  maxLength={2}
                  value={toothFdi}
                  onChange={(e) => setToothFdi(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="imaging-notes">Laudo / Observações clínicas (opcional)</Label>
                <Textarea
                  id="imaging-notes"
                  rows={2}
                  placeholder="Achados radiográficos, região anatômica ou observações clínicas..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {formError}
              </p>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={createMutation.isPending}>
                <ImagePlus className="mr-2 h-4 w-4" aria-hidden="true" />
                {createMutation.isPending ? "Salvando..." : "Salvar exame no prontuário"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Galeria Clínica de Imagens</CardTitle>
              <CardDescription>
                Clique em qualquer exame para abrir o negatoscópio com zoom, rotação, brilho e
                contraste.
              </CardDescription>
            </div>
            <Badge variant="outline">{filteredImages.length} exame(s)</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por título, dente FDI ou observação..."
                aria-label="Buscar exames de imagem"
                className="pl-9"
              />
            </div>

            <Select
              value={categoryFilter}
              onValueChange={(val) => setCategoryFilter(val as PatientImageCategory | "all")}
            >
              <SelectTrigger className="w-[220px]" aria-label="Filtrar por categoria">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {PATIENT_IMAGE_CATEGORIES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {PATIENT_IMAGE_CATEGORY_LABELS[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={includeArchived}
                onCheckedChange={(checked) => setIncludeArchived(Boolean(checked))}
              />
              Mostrar arquivadas
            </label>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Carregando exames de imagem...
            </div>
          ) : filteredImages.length === 0 ? (
            <EmptyState
              icon={ImagePlus}
              title="Nenhum exame de imagem encontrado"
              description="Anexe radiografias periapicais, panorâmicas ou fotos intraorais no formulário acima."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredImages.map((item) => (
                <article
                  key={item.id}
                  className={`flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xs ${
                    item.active ? "" : "opacity-75"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setInspectedImage(item)}
                    className="group relative aspect-video w-full overflow-hidden bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Inspecionar ${item.title}`}
                  >
                    <img
                      src={item.data_url}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-white">
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      Ampliar
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">
                          {PATIENT_IMAGE_CATEGORY_LABELS[item.category]}
                        </Badge>
                        {item.tooth_fdi && <Badge variant="outline">Dente {item.tooth_fdi}</Badge>}
                        {!item.active && <Badge variant="destructive">Arquivada</Badge>}
                      </div>
                      <h3 className="font-semibold text-text-strong">{item.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        Exame em {formatLocalDateBR(item.exam_date)}
                      </p>
                      {item.notes && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">{item.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setInspectedImage(item)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        Negatoscópio
                      </Button>

                      {item.active && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setArchiveTarget(item);
                            setArchiveReason("");
                            setArchiveError(null);
                          }}
                        >
                          <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Arquivar
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ImageLightboxDialog
        image={inspectedImage}
        open={Boolean(inspectedImage)}
        onOpenChange={(open) => {
          if (!open) setInspectedImage(null);
        }}
      />

      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null);
            setArchiveReason("");
            setArchiveError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Arquivar exame de imagem</DialogTitle>
            <DialogDescription>
              O arquivo não é excluído permanentemente — o registro e o motivo ficam preservados
              para auditoria clínica.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="archive-image-reason">Motivo do arquivamento</Label>
            <Textarea
              id="archive-image-reason"
              rows={3}
              placeholder="Ex.: Imagem tremida, substituída por nova tomada radiográfica"
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
            />
            {archiveError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {archiveError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={archiveMutation.isPending}
              onClick={handleConfirmArchive}
            >
              Confirmar arquivamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
