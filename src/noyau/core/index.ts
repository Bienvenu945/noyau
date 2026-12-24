/** Primitives transverses du noyau (contexte, permissions, audit, montants, erreurs). */
export const coreModule = {
  name: "core",
  description:
    "Primitives transverses du noyau (contexte, permissions, audit, montants, erreurs).",
} as const;

export * from "./errors.js";
export * from "./context.js";
export * from "./permissions.js";
export * from "./audit.js";
export * from "./money.js";
