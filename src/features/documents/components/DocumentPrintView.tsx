import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Lock, Printer, ShieldAlert } from "lucide-react";
import { ForbiddenError } from "@/shared/api/client";
import { sharedDemoDirectoryStore } from "@/shared/api/demo-directory-store";
import { formatISODateTimeBR, formatLocalDateBR } from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { DEMO_USERS, useSessionQuery } from "@/features/auth";
import { usePatientQuery } from "@/features/patients";
import { DOCUMENT_TYPE_LABELS } from "@/features/documents/schemas/document.schema";
import { usePatientDocumentQuery } from "@/features/documents/hooks/use-documents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function DocumentPrintView() {
  const { documentId } = useParams<{ documentId: string }>();
  const { data: session } = useSessionQuery();
  const { data: doc, isLoading, error } = usePatientDocumentQuery(documentId);
  const { data: patient, isLoading: isPatientLoading } = usePatientQuery(doc?.patient_id);

  if (isLoading || (Boolean(doc?.patient_id) && isPatientLoading)) {
    return (
      <div className="rounded-lg border border-border bg-white p-8 text-center text-sm text-muted-foreground">
        Carregando documento para impressão...
      </div>
    );
  }

  if (error instanceof ForbiddenError) {
    return (
      <div className="space-y-4 rounded-lg border border-destructive/40 bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" aria-hidden="true" />
        <h1 className="font-display text-lg font-semibold text-text-strong">Acesso restrito</h1>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        <Button asChild variant="outline" className="no-print">
          <Link to="/pacientes">Voltar para Pacientes</Link>
        </Button>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="space-y-4 rounded-lg border border-border bg-white p-8 text-center">
        <p className="text-sm text-muted-foreground">Documento não encontrado nesta clínica.</p>
        <Button asChild variant="outline" className="no-print">
          <Link to="/pacientes">Voltar para Pacientes</Link>
        </Button>
      </div>
    );
  }

  const author =
    sharedDemoDirectoryStore.findUserById(doc.clinic_id, doc.author_id) ??
    (session?.user.id === doc.author_id ? session.user : undefined) ??
    DEMO_USERS.find((u) => u.id === doc.author_id);

  const prescriptionItems = doc.metadata?.prescription_items ?? [];

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white px-4 py-3 shadow-xs print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link to={`/pacientes/${doc.patient_id}/documentos`}>
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Voltar aos documentos
          </Link>
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Imprimir / Salvar PDF
        </Button>
      </div>

      <article
        aria-label="Documento odontológico A4"
        className="rounded-lg border border-border bg-white p-8 text-text-strong shadow-xs print:border-0 print:p-0 print:shadow-none"
      >
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold">
              {session?.clinic.name ?? "Vitalis Odonto"}
            </h1>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {DOCUMENT_TYPE_LABELS[doc.type]}
            </p>
            <h2 className="font-display text-base font-semibold text-text-strong">{doc.title}</h2>
          </div>

          <div className="space-y-1 text-right text-xs">
            <div className="flex justify-end">
              <Badge variant="outline" className="gap-1 text-[11px]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Registro imutável
              </Badge>
            </div>
            <p>Emissão: {formatISODateTimeBR(doc.created_at)}</p>
            <p className="font-mono text-[10px] text-muted-foreground">ID: {doc.id}</p>
          </div>
        </header>

        <section className="mt-4 grid gap-4 border-b border-border pb-4 text-xs sm:grid-cols-2">
          <div>
            <h3 className="font-semibold uppercase tracking-wide text-muted-foreground">
              Paciente
            </h3>
            <p className="mt-1 text-sm font-semibold">{patient?.full_name ?? "Paciente"}</p>
            {patient && (
              <>
                <p>Nascimento: {formatLocalDateBR(patient.birth_date)}</p>
                {patient.cpf && <p>CPF: {formatCPF(patient.cpf)}</p>}
                <p>Contato: {formatPhoneBR(getOperationalPhone(patient))}</p>
                {patient.guardian && (
                  <p>
                    Responsável: {patient.guardian.full_name} ({patient.guardian.relationship})
                  </p>
                )}
              </>
            )}
          </div>

          <div>
            <h3 className="font-semibold uppercase tracking-wide text-muted-foreground">
              Profissional Emissor
            </h3>
            <p className="mt-1 text-sm font-semibold">
              {author?.full_name ?? "Profissional Responsável"}
            </p>
            {author?.cro && <p>{author.cro}</p>}
          </div>
        </section>

        {doc.type === "receituario" && prescriptionItems.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Medicamentos prescritos
            </h3>
            <ol className="space-y-2 rounded-md border border-border/80 bg-muted/10 p-4 text-xs">
              {prescriptionItems.map((item, idx) => (
                <li
                  key={`${item.medication}-${idx}`}
                  className="border-b border-border/50 pb-2 last:border-b-0 last:pb-0"
                >
                  <p className="text-sm font-semibold text-text-strong">
                    {idx + 1}. {item.medication}
                  </p>
                  <p className="mt-0.5 text-text-strong">Posologia: {item.dosage}</p>
                  {item.duration && (
                    <p className="text-muted-foreground">Duração: {item.duration}</p>
                  )}
                  {item.instructions && (
                    <p className="text-muted-foreground">Orientações: {item.instructions}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Conteúdo do documento
          </h3>
          <div className="whitespace-pre-wrap rounded-md border border-border/60 p-4 text-xs leading-relaxed text-text-strong">
            {doc.body}
          </div>
        </section>

        {doc.type === "atestado" && doc.metadata?.cid_authorized && doc.metadata.cid_code && (
          <section className="mt-3 text-xs text-muted-foreground">
            <p>
              <strong>CID-10 autorizado pelo paciente:</strong> {doc.metadata.cid_code}
            </p>
          </section>
        )}

        <footer className="mt-12 grid gap-8 pt-6 text-center text-xs sm:grid-cols-2">
          <div>
            <div className="mx-auto w-60 border-t border-text-strong pt-1.5">
              <p className="font-semibold">{author?.full_name ?? "Cirurgião-Dentista"}</p>
              {author?.cro && <p className="text-muted-foreground">{author.cro}</p>}
            </div>
          </div>
          <div>
            <div className="mx-auto w-60 border-t border-text-strong pt-1.5">
              <p className="font-semibold">
                {patient?.guardian
                  ? patient.guardian.full_name
                  : (patient?.full_name ?? "Paciente")}
              </p>
              <p className="text-muted-foreground">Paciente / Responsável Legal</p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
