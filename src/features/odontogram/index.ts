export {
  ALL_DECIDUOUS_FDI,
  ALL_PERMANENT_FDI,
  ALL_TOOTH_FACES,
  LOWER_LEFT_DECIDUOUS,
  LOWER_LEFT_PERMANENT,
  LOWER_RIGHT_DECIDUOUS,
  LOWER_RIGHT_PERMANENT,
  UPPER_LEFT_DECIDUOUS,
  UPPER_LEFT_PERMANENT,
  UPPER_RIGHT_DECIDUOUS,
  UPPER_RIGHT_PERMANENT,
  assertToothFDI,
  getDefaultDentitionForAge,
  getToothFaceLayout,
  getToothMetadata,
  resolveFaceLabel,
  type DentitionMode,
  type ToothMetadata,
} from "@/features/odontogram/lib/fdi";
export {
  ALL_TOOTH_CONDITIONS,
  FACE_SCOPED_CONDITIONS,
  ODONTOGRAM_VISUAL_META,
  WHOLE_TOOTH_CONDITIONS,
  defaultProcedureLabelForRecord,
  getConditionScopeRequirement,
  planRecordTransitionsOnAdd,
  resolveToothVisualSummary,
  validateOdontogramScope,
  type PreliminaryPlanItem,
  type PlannedOverlayTarget,
  type ReplacementOdontogramDraft,
  type ToothVisualSummary,
} from "@/features/odontogram/lib/odontogram-rules";
export {
  InMemoryOdontogramRepository,
  createInMemoryOdontogramRepository,
  odontogramRepository,
  type AddOdontogramRecordInput,
  type AddPreliminaryPlanItemInput,
  type ConsumePreliminaryPlanItemsInput,
  type OdontogramActor,
  type OdontogramRepository,
} from "@/features/odontogram/api/odontogram.repository";
export {
  useAddOdontogramRecordMutation,
  useAddPreliminaryPlanItemMutation,
  useCloseOdontogramRecordMutation,
  useOdontogramRecordsQuery,
  usePreliminaryPlanItemsQuery,
} from "@/features/odontogram/hooks/use-odontogram";
export { FaceSelector } from "@/features/odontogram/components/FaceSelector";
export { OdontogramCanvas } from "@/features/odontogram/components/OdontogramCanvas";
export { OdontogramLegend } from "@/features/odontogram/components/OdontogramLegend";
export { ToothFDI } from "@/features/odontogram/components/ToothFDI";
export { OdontogramPage } from "@/features/odontogram/pages/OdontogramPage";
