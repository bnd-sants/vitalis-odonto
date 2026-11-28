import type { BasisPoints, ClinicFinancePolicy, ID, PaymentMethod } from "@/shared/types/domain";
import { REPOSITORY_MODE, ValidationError } from "@/shared/api/client";

export const DEMO_CLINIC_CONFIG_MODE = REPOSITORY_MODE;

export const DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS: BasisPoints = 1000; // 10,00%
export const DEFAULT_MDR_BPS_BY_METHOD: Record<PaymentMethod, BasisPoints> = {
  pix: 0,
  cartao: 350, // 3,50%
  dinheiro: 0,
};

export interface FinancePolicyWriteInput {
  discount_audit_threshold_bps: BasisPoints;
  mdr_bps_by_method: Record<PaymentMethod, BasisPoints>;
}

function assertValidBps(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 10000) {
    throw new ValidationError(`${label} deve estar entre 0% e 100% (0 a 10000 bps).`);
  }
}

function clonePolicy(policy: ClinicFinancePolicy): ClinicFinancePolicy {
  return {
    ...policy,
    mdr_bps_by_method: { ...policy.mdr_bps_by_method },
  };
}

export class InMemoryDemoClinicConfigStore {
  private readonly policies = new Map<ID, ClinicFinancePolicy>();

  getFinancePolicy(clinicId: ID): ClinicFinancePolicy {
    let policy = this.policies.get(clinicId);
    if (!policy) {
      policy = {
        clinic_id: clinicId,
        discount_audit_threshold_bps: DEFAULT_DISCOUNT_AUDIT_THRESHOLD_BPS,
        mdr_bps_by_method: { ...DEFAULT_MDR_BPS_BY_METHOD },
        updated_at: "2026-01-10T12:00:00.000Z",
      };
      this.policies.set(clinicId, policy);
    }
    return clonePolicy(policy);
  }

  updateFinancePolicy(
    clinicId: ID,
    input: FinancePolicyWriteInput,
    nowIso: string,
  ): ClinicFinancePolicy {
    assertValidBps(input.discount_audit_threshold_bps, "Teto de auditoria de desconto");
    assertValidBps(input.mdr_bps_by_method.pix, "Taxa MDR PIX");
    assertValidBps(input.mdr_bps_by_method.cartao, "Taxa MDR Cartão");
    assertValidBps(input.mdr_bps_by_method.dinheiro, "Taxa MDR Dinheiro");

    const updated: ClinicFinancePolicy = {
      clinic_id: clinicId,
      discount_audit_threshold_bps: input.discount_audit_threshold_bps,
      mdr_bps_by_method: {
        pix: input.mdr_bps_by_method.pix,
        cartao: input.mdr_bps_by_method.cartao,
        dinheiro: input.mdr_bps_by_method.dinheiro,
      },
      updated_at: nowIso,
    };

    this.policies.set(clinicId, clonePolicy(updated));
    return clonePolicy(updated);
  }
}

export function createDemoClinicConfigStore(): InMemoryDemoClinicConfigStore {
  return new InMemoryDemoClinicConfigStore();
}

export const sharedDemoClinicConfigStore = new InMemoryDemoClinicConfigStore();
