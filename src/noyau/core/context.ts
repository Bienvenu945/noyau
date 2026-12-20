import { randomUUID } from "node:crypto";
import { ValidationError } from "./errors.js";

/** Contexte obligatoire porté par toute opération métier. */
export interface Contexte {
  readonly organisationId: string;
  readonly utilisateurId: string;
}

/** Horloge injectable pour des tests déterministes. */
export interface Clock {
  now(): Date;
}

/** Générateur d'identifiants injectable pour des tests déterministes. */
export interface IdGenerator {
  nextId(): string;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export const uuidGenerator: IdGenerator = {
  nextId: () => randomUUID(),
};

export function creerContexte(organisationId: string, utilisateurId: string): Contexte {
  if (typeof organisationId !== "string" || organisationId.trim().length === 0) {
    throw new ValidationError("L'identifiant d'organisation du contexte est requis.");
  }
  if (typeof utilisateurId !== "string" || utilisateurId.trim().length === 0) {
    throw new ValidationError("L'identifiant d'utilisateur du contexte est requis.");
  }
  return Object.freeze({
    organisationId: organisationId.trim(),
    utilisateurId: utilisateurId.trim(),
  });
}

export function assertContexte(value: unknown): asserts value is Contexte {
  if (value === null || typeof value !== "object") {
    throw new ValidationError("Contexte obligatoire manquant.");
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.organisationId !== "string" ||
    candidate.organisationId.trim().length === 0
  ) {
    throw new ValidationError("Contexte invalide : organisationId manquant.");
  }
  if (
    typeof candidate.utilisateurId !== "string" ||
    candidate.utilisateurId.trim().length === 0
  ) {
    throw new ValidationError("Contexte invalide : utilisateurId manquant.");
  }
}
