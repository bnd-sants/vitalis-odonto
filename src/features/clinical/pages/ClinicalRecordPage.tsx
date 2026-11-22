import { useOutletContext } from "react-router-dom";
import type { Anamnesis, Patient } from "@/shared/types/domain";
import { useAppointmentsQuery } from "@/features/schedule";
import { useAnamnesisVersionsQuery } from "@/features/clinical/anamnesis/hooks/use-anamnesis";
import { AnamnesisForm } from "@/features/clinical/anamnesis/components/AnamnesisForm";
import { useEvolutionsQuery } from "@/features/clinical/evolutions/hooks/use-evolutions";
import { SOAPTimeline } from "@/features/clinical/evolutions/components/SOAPTimeline";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface PatientOutletContext {
  patient: Patient;
  currentAnamnesis: Anamnesis | null | undefined;
}

export function ClinicalRecordPage() {
  const { patient, currentAnamnesis } = useOutletContext<PatientOutletContext>();
  const { data: versions = [], isLoading: loadingVersions } = useAnamnesisVersionsQuery(patient.id);
  const { data: evolutions = [], isLoading: loadingEvolutions } = useEvolutionsQuery(patient.id);
  const { data: appointments = [] } = useAppointmentsQuery();

  return (
    <Tabs defaultValue="anamnesis" className="space-y-4">
      <TabsList>
        <TabsTrigger value="anamnesis">Anamnese</TabsTrigger>
        <TabsTrigger value="evolutions">Evoluções SOAP</TabsTrigger>
      </TabsList>

      <TabsContent value="anamnesis">
        {loadingVersions ? (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
            Carregando histórico de anamnese...
          </div>
        ) : (
          <AnamnesisForm
            patient={patient}
            currentAnamnesis={currentAnamnesis}
            versions={versions}
          />
        )}
      </TabsContent>

      <TabsContent value="evolutions">
        {loadingEvolutions ? (
          <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
            Carregando evoluções clínicas...
          </div>
        ) : (
          <SOAPTimeline patient={patient} evolutions={evolutions} appointments={appointments} />
        )}
      </TabsContent>
    </Tabs>
  );
}
