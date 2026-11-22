import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";

export function PrintLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-screen bg-muted/30 py-6 print:min-h-0 print:bg-white print:py-0">
      <main className="mx-auto max-w-[210mm] px-4 print:max-w-none print:px-0">
        {children ?? <Outlet />}
      </main>
    </div>
  );
}
