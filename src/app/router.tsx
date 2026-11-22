import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PrintLayout } from "@/app/layouts/PrintLayout";
import { ModulePlaceholderPage } from "@/app/layouts/ModulePlaceholderPage";
import { NotFoundPage } from "@/app/layouts/NotFoundPage";
import { LoginPage, RequireAuth, RequirePermission } from "@/features/auth";
import {
  PatientFormPage,
  PatientIndexRedirect,
  PatientListPage,
  PatientOverviewPage,
} from "@/features/patients";
import { SchedulePage } from "@/features/schedule";
import { ClinicalRecordPage } from "@/features/clinical";
import { OdontogramPage } from "@/features/odontogram";
import {
  BudgetPrintView,
  TreatmentPlanDetailPage,
  TreatmentPlanListPage,
} from "@/features/treatment-plans";

export const appRouter = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/orcamentos/:planId/imprimir",
    element: (
      <RequireAuth>
        <RequirePermission permission="plans:read">
          <PrintLayout>
            <BudgetPrintView />
          </PrintLayout>
        </RequirePermission>
      </RequireAuth>
    ),
  },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        element: <Navigate to="/agenda" replace />,
      },
      {
        path: "agenda",
        element: (
          <RequirePermission permission="schedule:view">
            <SchedulePage />
          </RequirePermission>
        ),
      },
      {
        path: "pacientes",
        element: (
          <RequirePermission permission="patients:read">
            <PatientListPage />
          </RequirePermission>
        ),
      },
      {
        path: "pacientes/novo",
        element: (
          <RequirePermission permission="patients:write">
            <PatientFormPage />
          </RequirePermission>
        ),
      },
      {
        path: "pacientes/:patientId",
        element: (
          <RequirePermission permission="patients:read">
            <PatientLayout />
          </RequirePermission>
        ),
        children: [
          {
            index: true,
            element: <PatientIndexRedirect />,
          },
          {
            path: "dados",
            element: <PatientOverviewPage />,
          },
          {
            path: "editar",
            element: (
              <RequirePermission permission="patients:write">
                <PatientFormPage />
              </RequirePermission>
            ),
          },
          {
            path: "prontuario",
            element: (
              <RequirePermission permission="clinical:access">
                <ClinicalRecordPage />
              </RequirePermission>
            ),
          },
          {
            path: "odontograma",
            element: (
              <RequirePermission permission="clinical:access">
                <OdontogramPage />
              </RequirePermission>
            ),
          },
          {
            path: "planos",
            element: (
              <RequirePermission permission="plans:read">
                <TreatmentPlanListPage />
              </RequirePermission>
            ),
          },
          {
            path: "planos/:planId",
            element: (
              <RequirePermission permission="plans:read">
                <TreatmentPlanDetailPage />
              </RequirePermission>
            ),
          },
        ],
      },
      {
        path: "financeiro",
        element: (
          <RequirePermission permission="finance:access">
            <ModulePlaceholderPage
              title="Financeiro da Clínica"
              stageLabel="Prompt 05 — Financeiro"
              description="Contas a receber, baixa integral e fluxo de caixa diário em BRL (centavos)."
            />
          </RequirePermission>
        ),
      },
      {
        path: "configuracoes",
        element: (
          <RequirePermission permission="settings:access">
            <ModulePlaceholderPage
              title="Configurações da Clínica"
              stageLabel="Prompt 05 — Gestão"
              description="Gerenciamento de usuários, papéis e cadeiras de atendimento."
            />
          </RequirePermission>
        ),
      },
      {
        path: "*",
        element: <NotFoundPage />,
      },
    ],
  },
]);
