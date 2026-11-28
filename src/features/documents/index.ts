export {
  CLINICAL_DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  createPatientDocumentSchema,
  isClinicalDocumentType,
  patientDocumentMetadataSchema,
  patientDocumentTypeSchema,
  prescriptionLineItemSchema,
  type CreatePatientDocumentInput,
  type PrescriptionLineItemInput,
  type ValidatedCreatePatientDocument,
} from "@/features/documents/schemas/document.schema";
export {
  buildCertificateDocument,
  buildContractDocument,
  buildPrescriptionDocument,
  buildTcleDocument,
  type CertificateTemplateInput,
  type ContractTemplateInput,
  type GeneratedDocumentTemplate,
  type PrescriptionTemplateInput,
  type TcleTemplateInput,
  type TemplateClinicInfo,
  type TemplateProfessionalInfo,
} from "@/features/documents/lib/document-templates";
export {
  DOCUMENTS_REPOSITORY_MODE,
  InMemoryDocumentsRepository,
  createInMemoryDocumentsRepository,
  documentsRepository,
  type DocumentActor,
  type DocumentsRepository,
  type InMemoryDocumentsRepositoryOptions,
} from "@/features/documents/api/documents.repository";
export {
  useCreatePatientDocumentMutation,
  usePatientDocumentQuery,
  usePatientDocumentsQuery,
} from "@/features/documents/hooks/use-documents";
export { DocumentPrintView } from "@/features/documents/components/DocumentPrintView";
export { PatientDocumentsPage } from "@/features/documents/pages/PatientDocumentsPage";
