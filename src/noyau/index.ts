/** Noyau modulaire de gestion des organisations. */
import { cliModule } from "./cli/index.js";
import { coreModule } from "./core/index.js";
import { domainsModule } from "./domains/index.js";
import { storageModule } from "./storage/index.js";

export interface NoyauModuleInfo {
  readonly name: string;
  readonly description: string;
}

export const noyau = {
  name: "noyau",
  version: "0.2.0",
  description: "Noyau modulaire de gestion des organisations",
  wave: "V0.2 — Personnes et structure",
  nextWave: "V0.3 — Montants, comptes, journal",
  modules: [coreModule, domainsModule, storageModule, cliModule] as readonly NoyauModuleInfo[],
} as const;

export { cliModule, coreModule, domainsModule, storageModule };
export * from "./core/index.js";
export * from "./domains/index.js";
export * from "./storage/index.js";
