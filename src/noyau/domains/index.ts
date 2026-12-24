/** Domaines métier du noyau (organisations, personnes, finances, activités). */
export const domainsModule = {
  name: "domains",
  description:
    "Domaines métier du noyau (organisations, personnes, finances, activités).",
} as const;

export * from "./organisations/models.js";
export * from "./organisations/service.js";
export * from "./personnes/models.js";
export * from "./personnes/service.js";
export * from "./finances/models.js";
export * from "./finances/service.js";
