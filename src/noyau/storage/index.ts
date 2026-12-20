/** Contrats et implémentations de stockage du noyau. */
export const storageModule = {
  name: "storage",
  description: "Contrats et implémentations de stockage du noyau.",
} as const;

export * from "./contracts.js";
export * from "./memory.js";
