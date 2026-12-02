import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "@/app/layouts/AppLayout";
import { PatientLayout } from "@/app/layouts/PatientLayout";
import { PrintLayout } from "@/app/layouts/PrintLayout";
import { NotFoundPage } from "@/app/layouts/NotFoundPage";
import { RequireAuth, RequirePermission } from "@/features/auth";
import { PatientIndexRedirect } from "@/features/patients";

const LoginPage = lazy(() =>
  import("@/features/auth/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const SchedulePage = lazy(() =>
  import("@/features/schedule/pages/SchedulePage").then((m) => ({ default: m.SchedulePage })),
);
const PatientListPage = lazy(() =>
  import("@/features/patients/pages/PatientListPage").then((m) => ({ default: m.PatientListPage })),
);
const PatientFormPage = lazy(() =>
  import("@/features/patients/pages/PatientFormPage").then((m) => ({ default: m.PatientFormPage })),
);
const PatientOverviewPage = lazy(() =>
  import("@/features/patients/pages/PatientOverviewPage").then((m) => ({
    default: m.PatientOverviewPage,
  })),
);
const ClinicalRecordPage = lazy(() =>
  import("@/features/clinical/pages/ClinicalRecordPage").then((m) => ({
    default: m.ClinicalRecordPage,
  })),
);
const OdontogramPage = lazy(() =>
  import("@/features/odontogram/pages/OdontogramPage").then((m) => ({
    default: m.OdontogramPage,
  })),
);
const PatientImagingPage = lazy(() =>
  import("@/features/imaging/pages/PatientImagingPage").then((m) => ({
    default: m.PatientImagingPage,
  })),
);
const TreatmentPlanListPage = lazy(() =>
  import("@/features/treatment-plans/pages/TreatmentPlanListPage").then((m) => ({
    default: m.TreatmentPlanListPage,
  })),
);
const TreatmentPlanDetailPage = lazy(() =>
  import("@/features/treatment-plans/pages/TreatmentPlanDetailPage").then((m) => ({
    default: m.TreatmentPlanDetailPage,
  })),
);
const BudgetPrintView = lazy(() =>
  import("@/features/treatment-plans/components/BudgetPrintView").then((m) => ({
    default: m.BudgetPrintView,
  })),
);
const PatientDocumentsPage = lazy(() =>
  import("@/features/documents/pages/PatientDocumentsPage").then((m) => ({
    default: m.PatientDocumentsPage,
  })),
);
const DocumentPrintView = lazy(() =>
  import("@/features/documents/components/DocumentPrintView").then((m) => ({
    default: m.DocumentPrintView,
  })),
);
const FinanceDashboardPage = lazy(() =>
  import("@/features/finance/pages/FinanceDashboardPage").then((m) => ({
    default: m.FinanceDashboardPage,
  })),
);
const ProsthesisLabPage = lazy(() =>
  import("@/features/prosthesis/pages/ProsthesisLabPage").then((m) => ({
    default: m.ProsthesisLabPage,
  })),
);
const OpportunitiesPage = lazy(() =>
  import("@/features/opportunities/pages/OpportunitiesPage").then((m) => ({
    default: m.OpportunitiesPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@/features/settings/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);

function withSuspense(node: ReactNode) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted-foreground">
          Carregando módulo...
        </div>
      }
    >
      {node}
    </Suspense>
  );
}

const routerBasename = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

export const appRouter = createBrowserRouter(
  [
    {
      path: "/login",
      element: withSuspense(<LoginPage />),
    },
    {
      path: "/orcamentos/:planId/imprimir",
      element: (
        <RequireAuth>
          <RequirePermission permission="plans:read">
            <PrintLayout>{withSuspense(<BudgetPrintView />)}</PrintLayout>
          </RequirePermission>
        </RequireAuth>
      ),
    },
    {
      path: "/documentos/:documentId/imprimir",
      element: (
        <RequireAuth>
          <RequirePermission permission="documents:read">
            <PrintLayout>{withSuspense(<DocumentPrintView />)}</PrintLayout>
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
              {withSuspense(<SchedulePage />)}
            </RequirePermission>
          ),
        },
        {
          path: "pacientes",
          element: (
            <RequirePermission permission="patients:read">
              {withSuspense(<PatientListPage />)}
            </RequirePermission>
          ),
        },
        {
          path: "pacientes/novo",
          element: (
            <RequirePermission permission="patients:write">
              {withSuspense(<PatientFormPage />)}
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
              element: withSuspense(<PatientOverviewPage />),
            },
            {
              path: "editar",
              element: (
                <RequirePermission permission="patients:write">
                  {withSuspense(<PatientFormPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "prontuario",
              element: (
                <RequirePermission permission="clinical:access">
                  {withSuspense(<ClinicalRecordPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "odontograma",
              element: (
                <RequirePermission permission="clinical:access">
                  {withSuspense(<OdontogramPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "imagens",
              element: (
                <RequirePermission permission="clinical:access">
                  {withSuspense(<PatientImagingPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "planos",
              element: (
                <RequirePermission permission="plans:read">
                  {withSuspense(<TreatmentPlanListPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "planos/:planId",
              element: (
                <RequirePermission permission="plans:read">
                  {withSuspense(<TreatmentPlanDetailPage />)}
                </RequirePermission>
              ),
            },
            {
              path: "documentos",
              element: (
                <RequirePermission permission="documents:read">
                  {withSuspense(<PatientDocumentsPage />)}
                </RequirePermission>
              ),
            },
          ],
        },
        {
          path: "financeiro",
          element: (
            <RequirePermission anyPermission={["finance:access", "finance:commissions_own"]}>
              {withSuspense(<FinanceDashboardPage />)}
            </RequirePermission>
          ),
        },
        {
          path: "protese",
          element: (
            <RequirePermission permission="prosthesis:access">
              {withSuspense(<ProsthesisLabPage />)}
            </RequirePermission>
          ),
        },
        {
          path: "oportunidades",
          element: (
            <RequirePermission permission="opportunities:access">
              {withSuspense(<OpportunitiesPage />)}
            </RequirePermission>
          ),
        },
        {
          path: "configuracoes",
          element: (
            <RequirePermission permission="settings:access">
              {withSuspense(<SettingsPage />)}
            </RequirePermission>
          ),
        },
        {
          path: "*",
          element: <NotFoundPage />,
        },
      ],
    },
  ],
  { basename: routerBasename },
);
