export const REPOSITORY_MODE = "demo-in-memory" as const;
export const IS_PRODUCTION_BACKEND_READY = false as const;

/**
 * Requisitos bloqueantes antes de liberar o sistema para ambiente de produção.
 * O adaptador atual roda 100% em memória no navegador apenas para demonstração.
 */
export const PRODUCTION_GO_LIVE_BLOCKERS: readonly string[] = [
  "Autenticação individual real com hash seguro de senha, expiração de sessão e RBAC validado no servidor.",
  "API persistente com PostgreSQL + Row Level Security (RLS) e FKs compostas por clinic_id.",
  "Backup automático criptografado com teste periódico de restauração e trilha de auditoria imutável.",
  "Hospedagem sob HTTPS/TLS estrito, cabeçalhos de segurança e conformidade LGPD sem dados em memória/logs.",
];

export type AppErrorCode =
  "VALIDATION_ERROR" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";

/** Typed repository/API error preserving domain error semantics. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status: number;

  constructor(code: AppErrorCode, message: string, status: number) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super("VALIDATION_ERROR", message, 400);
    this.name = "ValidationError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Autenticação necessária.") {
    super("UNAUTHORIZED", message, 401);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Sem permissão para executar esta ação.") {
    super("FORBIDDEN", message, 403);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Registro não encontrado.") {
    super("NOT_FOUND", message, 404);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super("CONFLICT", message, 409);
    this.name = "ConflictError";
  }
}

export interface GoLiveCheckOptions {
  productionFlag?: boolean;
  repositoryMode?: string;
  backendReady?: boolean;
}

/**
 * Guard explícito contra uso acidental do modo DEMO em memória como ambiente de produção.
 */
export function assertGoLiveAllowed(options: GoLiveCheckOptions = {}): void {
  const productionFlag = options.productionFlag ?? false;
  const repositoryMode = options.repositoryMode ?? REPOSITORY_MODE;
  const backendReady = options.backendReady ?? IS_PRODUCTION_BACKEND_READY;

  if (productionFlag && (repositoryMode === "demo-in-memory" || !backendReady)) {
    throw new ForbiddenError(
      "Go-live bloqueado: o adaptador DEMO em memória não possui Auth real, API persistente, backup nem HTTPS.",
    );
  }
}
