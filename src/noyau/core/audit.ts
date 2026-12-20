import type { Contexte } from "./context.js";

/** Entrée immuable du journal d'audit d'une organisation. */
export interface AuditEntry {
  readonly id: string;
  readonly organisationId: string;
  readonly utilisateurId: string;
  readonly action: string;
  readonly cibleType: string;
  readonly cibleId: string;
  readonly details: Readonly<Record<string, string | number | boolean | null>>;
  readonly horodatage: string;
}

export function creerEntreeAudit(params: {
  id: string;
  ctx: Contexte;
  action: string;
  cibleType: string;
  cibleId: string;
  details?: Readonly<Record<string, string | number | boolean | null>>;
  horodatage: Date;
}): AuditEntry {
  return Object.freeze({
    id: params.id,
    organisationId: params.ctx.organisationId,
    utilisateurId: params.ctx.utilisateurId,
    action: params.action,
    cibleType: params.cibleType,
    cibleId: params.cibleId,
    details: Object.freeze({ ...(params.details ?? {}) }),
    horodatage: params.horodatage.toISOString(),
  });
}
