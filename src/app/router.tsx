import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PrintLayout } from "@/app/layouts/PrintLayout";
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
import { DocumentPrintView, PatientDocumentsPage } from "@/features/documents";
import { FinanceDashboardPage } from "@/features/finance";
import { ProsthesisLabPage } from "@/features/prosthesis";
import { OpportunitiesPage } from "@/features/opportunities";
import { SettingsPage } from "@/features/settings";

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
    path: "/documentos/:documentId/imprimir",
    element: (
      <RequireAuth>
        <RequirePermission permission="documents:read">
          <PrintLayout>
            <DocumentPrintView />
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
          {
            path: "documentos",
            element: (
              <RequirePermission permission="documents:read">
                <PatientDocumentsPage />
              </RequirePermission>
            ),
          },
        ],
      },
      {
        path: "financeiro",
        element: (
          <RequirePermission anyPermission={["finance:access", "finance:commissions_own"]}>
            <FinanceDashboardPage />
          </RequirePermission>
        ),
      },
      {
        path: "protese",
        element: (
          <RequirePermission permission="prosthesis:access">
            <ProsthesisLabPage />
          </RequirePermission>
        ),
      },
      {
        path: "oportunidades",
        element: (
          <RequirePermission permission="opportunities:access">
            <OpportunitiesPage />
          </RequirePermission>
        ),
      },
      {
        path: "configuracoes",
        element: (
          <RequirePermission permission="settings:access">
            <SettingsPage />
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
