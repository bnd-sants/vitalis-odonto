import type { PatientTagCode } from "@/shared/types/domain";
import { cn } from "@/lib/utils";
import { getPatientTagConfig } from "@/features/patients/lib/patient-tags";

interface PatientTagBadgeProps {
  tag: PatientTagCode;
  className?: string;
}

export function PatientTagBadge({ tag, className }: PatientTagBadgeProps) {
  const config = getPatientTagConfig(tag);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight",
        config.badgeClassName,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", config.dotClassName)} aria-hidden />
      <span>{config.label}</span>
    </span>
  );
}
