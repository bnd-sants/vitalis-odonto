import { Link } from "react-router-dom";
import { ChevronRight, Phone, ShieldCheck } from "lucide-react";
import type { Patient } from "@/shared/types/domain";
import { calculateAgeYears, formatLocalDateBR, isMinor } from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { StatusPill } from "@/shared/components/StatusPill";
import { PatientTagBadge } from "@/features/patients/components/PatientTagBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";

interface PatientTableProps {
  patients: Patient[];
}

export function PatientTable({ patients }: PatientTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Paciente</TableHead>
            <TableHead>Nascimento / Idade</TableHead>
            <TableHead>Contato operacional</TableHead>
            <TableHead>CPF</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {patients.map((patient) => {
            const minor = isMinor(patient.birth_date);
            const age = calculateAgeYears(patient.birth_date);
            const operationalPhone = getOperationalPhone(patient);
            const usesGuardianPhone = Boolean(patient.guardian?.phone_e164);

            return (
              <TableRow key={patient.id}>
                <TableCell>
                  <div className="font-medium text-text-strong">
                    <Link
                      to={`/pacientes/${patient.id}`}
                      className="hover:text-primary hover:underline"
                    >
                      {patient.full_name}
                    </Link>
                  </div>
                  {patient.guardian && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Resp.: {patient.guardian.full_name} ({patient.guardian.relationship})
                    </p>
                  )}
                  {patient.tags && patient.tags.length > 0 && (
                    <div
                      className="mt-1.5 flex flex-wrap gap-1"
                      aria-label="Etiquetas operacionais"
                    >
                      {patient.tags.map((tag) => (
                        <PatientTagBadge key={tag} tag={tag} />
                      ))}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  <span>{formatLocalDateBR(patient.birth_date)}</span>
                  <span className="ml-1.5 text-xs text-text-strong">({age} anos)</span>
                  {minor && (
                    <span className="ml-2 inline-flex rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-medium text-primary-800">
                      Menor
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5 text-sm text-text-strong">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>{formatPhoneBR(operationalPhone)}</span>
                  </div>
                  {usesGuardianPhone && (
                    <p className="text-[11px] text-muted-foreground">Via responsável</p>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {patient.cpf ? formatCPF(patient.cpf) : "—"}
                </TableCell>
                <TableCell>
                  <StatusPill status={patient.active ? "ativo" : "inativo"} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="sm">
                    <Link to={`/pacientes/${patient.id}`}>
                      Abrir <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
