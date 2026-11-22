import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import {
  useCreatePatientMutation,
  usePatientQuery,
  useUpdatePatientMutation,
} from "@/features/patients/hooks/use-patients";
import { PatientForm } from "@/features/patients/components/PatientForm";
import type { PatientInput } from "@/features/patients/schemas/patient.schema";
import { Button } from "@/components/ui/button";

export function PatientFormPage() {
  const { patientId } = useParams<{ patientId?: string }>();
  const isEditing = Boolean(patientId);
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const { data: patient, isLoading } = usePatientQuery(patientId);
  const createMutation = useCreatePatientMutation();
  const updateMutation = useUpdatePatientMutation(patientId ?? "");

  if (isEditing && isLoading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
        Carregando dados do paciente...
      </div>
    );
  }

  if (isEditing && !patient) {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted-foreground">Paciente não encontrado nesta clínica.</p>
        <Button asChild variant="outline">
          <Link to="/pacientes">Voltar para Pacientes</Link>
        </Button>
      </div>
    );
  }

  const handleSubmit = async (values: PatientInput) => {
    setServerError(null);
    try {
      if (isEditing && patientId) {
        const updated = await updateMutation.mutateAsync(values);
        toast.success("Cadastro do paciente atualizado.");
        navigate(`/pacientes/${updated.id}/dados`);
      } else {
        const created = await createMutation.mutateAsync(values);
        toast.success("Paciente cadastrado com sucesso.");
        navigate(`/pacientes/${created.id}`);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Falha ao salvar paciente.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to={isEditing && patientId ? `/pacientes/${patientId}/dados` : "/pacientes"}>
            <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Voltar
          </Link>
        </Button>
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-strong">
            {isEditing ? "Editar Paciente" : "Novo Paciente"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEditing
              ? "Atualize os dados cadastrais e de contato operacional."
              : "Preencha os dados cadastrais. Menores ou incapazes exigem responsável legal."}
          </p>
        </div>
      </div>

      <PatientForm
        initialPatient={patient}
        submitLabel={isEditing ? "Salvar alterações" : "Cadastrar paciente"}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        serverError={serverError}
        onSubmit={handleSubmit}
        onCancel={() =>
          navigate(isEditing && patientId ? `/pacientes/${patientId}/dados` : "/pacientes")
        }
      />
    </div>
  );
}
