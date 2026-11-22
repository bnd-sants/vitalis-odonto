import { Link, useOutletContext } from "react-router-dom";
import { Mail, MapPin, Pencil, Phone, ShieldCheck, UserRound } from "lucide-react";
import type { Patient } from "@/shared/types/domain";
import {
  calculateAgeYears,
  formatISODateTimeBR,
  formatLocalDateBR,
  isMinor,
} from "@/shared/lib/date";
import { formatPhoneBR, getOperationalPhone } from "@/shared/lib/phone";
import { formatCPF } from "@/shared/lib/validation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PatientOverviewPage() {
  const { patient } = useOutletContext<{ patient: Patient }>();
  const minor = isMinor(patient.birth_date);
  const age = calculateAgeYears(patient.birth_date);
  const operationalPhone = getOperationalPhone(patient);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
            Dados Cadastrais
          </CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link to={`/pacientes/${patient.id}/editar`}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div>
            <span className="block text-xs text-muted-foreground">Nome completo</span>
            <span className="font-medium text-text-strong">{patient.full_name}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-muted-foreground">Nascimento</span>
              <span className="font-medium text-text-strong">
                {formatLocalDateBR(patient.birth_date)} ({age} anos)
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">CPF</span>
              <span className="font-medium text-text-strong">
                {patient.cpf ? formatCPF(patient.cpf) : "Não informado"}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-muted-foreground">Telefone do paciente</span>
              <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {formatPhoneBR(patient.phone_e164)}
              </span>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">E-mail</span>
              <span className="inline-flex items-center gap-1 font-medium text-text-strong">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {patient.email ?? "Não informado"}
              </span>
            </div>
          </div>
          <div>
            <span className="block text-xs text-muted-foreground">Endereço</span>
            <span className="inline-flex items-center gap-1 font-medium text-text-strong">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              {patient.address ?? "Não informado"}
            </span>
          </div>
          <div className="border-t border-border pt-2 text-xs text-muted-foreground">
            Atualizado em {formatISODateTimeBR(patient.updated_at)}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Responsável Legal & Contato Operacional
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-lg border border-primary/20 bg-primary-50/50 p-3">
            <span className="block text-xs font-medium text-primary-800">
              Contato operacional para confirmações
            </span>
            <p className="mt-0.5 text-base font-semibold text-text-strong">
              {formatPhoneBR(operationalPhone)}
            </p>
            <p className="text-xs text-muted-foreground">
              {patient.guardian
                ? "Direcionado automaticamente ao responsável legal."
                : "Direcionado ao próprio paciente."}
            </p>
          </div>

          {patient.guardian ? (
            <div className="space-y-2.5">
              <div>
                <span className="block text-xs text-muted-foreground">Nome do responsável</span>
                <span className="font-medium text-text-strong">{patient.guardian.full_name}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs text-muted-foreground">Vínculo</span>
                  <span className="font-medium text-text-strong">
                    {patient.guardian.relationship}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-muted-foreground">CPF</span>
                  <span className="font-medium text-text-strong">
                    {patient.guardian.cpf ? formatCPF(patient.guardian.cpf) : "Não informado"}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {minor
                ? "Paciente menor de idade — adicione um responsável legal."
                : "Paciente adulto sem responsável legal vinculado."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
