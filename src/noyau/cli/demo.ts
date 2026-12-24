import {
  type Clock,
  FinancesService,
  type IdGenerator,
  MemoryStore,
  Money,
  OrganisationService,
} from "../index.js";

/**
 * Démo CLI V0.4 : scénario chiffré vérifiable à la main couvrant
 * ouverture, recette encaissée, créance réglée en 2 fois, emprunt reçu/remboursé,
 * dépense payée, virement et soldes finaux.
 */
export function executerDemo(): string {
  let seq = 0;
  const clock: Clock = { now: () => new Date("2026-03-15T10:00:00.000Z") };
  const idGenerator: IdGenerator = {
    nextId: () => {
      seq += 1;
      return `demo-${seq}`;
    },
  };

  const store = new MemoryStore();
  const orgService = new OrganisationService(store, store, { clock, idGenerator });
  const finances = new FinancesService(store, store, orgService, { clock, idGenerator });

  const { organisation, contexte } = orgService.bootstrapOrganisation({
    nom: "Association Démo Horizon",
    secteur: "association",
    nomAdmin: "Amina Trésorière",
    identifiantAdmin: "amina@horizon.demo",
  });

  const caisse = finances.creerCompte(contexte, {
    nom: "Caisse Principale",
    type: "caisse",
    devise: "USD",
    ouverture: { montant: Money.from("100.00", "USD"), dateMetier: "2026-03-01" },
  });
  const banque = finances.creerCompte(contexte, {
    nom: "Banque",
    type: "banque",
    devise: "USD",
  });

  const catCotisation = finances.creerCategorie(contexte, {
    nom: "Cotisations",
    type: "recette",
  });
  const catLoyer = finances.creerCategorie(contexte, {
    nom: "Loyer",
    type: "depense",
  });

  const lignes: string[] = [];
  lignes.push(`=== DÉMO NOYAU V0.4 — ${organisation.nom} ===`);
  lignes.push(`1. Ouverture Caisse Principale        : +100.00 USD -> Solde = 100.00 USD`);

  finances.enregistrerRecette(contexte, {
    compteId: caisse.id,
    categorieId: catCotisation.id,
    montant: Money.from("50.00", "USD"),
    dateMetier: "2026-03-02",
    libelle: "Cotisation membre #1",
  });
  lignes.push(`2. Recette encaissée (Cotisation #1)  :  +50.00 USD -> Solde = 150.00 USD | Recettes = 50.00 USD`);

  finances.enregistrerDepense(contexte, {
    compteId: caisse.id,
    categorieId: catLoyer.id,
    montant: Money.from("30.00", "USD"),
    dateMetier: "2026-03-03",
    libelle: "Loyer local",
  });
  lignes.push(`3. Dépense payée (Loyer local)        :  -30.00 USD -> Solde = 120.00 USD | Dépenses = 30.00 USD`);

  const creance = finances.creerObligation(contexte, {
    nature: "recette",
    categorieId: catCotisation.id,
    principal: Money.from("100.00", "USD"),
    dateMetier: "2026-03-04",
    libelle: "Cotisation membre #2 (due)",
  });
  lignes.push(`4. Recette attendue (Créance 100 USD) :    0.00 USD -> Solde = 120.00 USD | Reste dû = 100.00 USD`);

  finances.reglerObligation(contexte, {
    obligationId: creance.obligation.id,
    compteId: caisse.id,
    montant: Money.from("40.00", "USD"),
    dateMetier: "2026-03-06",
  });
  lignes.push(`5. Règlement partiel créance          :  +40.00 USD -> Solde = 160.00 USD | Reste dû = 60.00 USD | Recettes = 90.00 USD`);

  finances.reglerObligation(contexte, {
    obligationId: creance.obligation.id,
    compteId: caisse.id,
    montant: Money.from("60.00", "USD"),
    dateMetier: "2026-03-08",
  });
  lignes.push(`6. Règlement final créance            :  +60.00 USD -> Solde = 220.00 USD | Reste dû = 0.00 USD (soldée) | Recettes = 150.00 USD`);

  const emprunt = finances.creerObligation(contexte, {
    nature: "emprunt",
    compteId: caisse.id,
    principal: Money.from("200.00", "USD"),
    dateMetier: "2026-03-10",
    libelle: "Emprunt trésorerie",
  });
  lignes.push(`7. Emprunt reçu                       : +200.00 USD -> Solde = 420.00 USD | Dette = 200.00 USD | Recettes = 150.00 USD`);

  finances.reglerObligation(contexte, {
    obligationId: emprunt.obligation.id,
    compteId: caisse.id,
    montant: Money.from("80.00", "USD"),
    dateMetier: "2026-03-12",
  });
  lignes.push(`8. Remboursement partiel emprunt      :  -80.00 USD -> Solde = 340.00 USD | Dette restante = 120.00 USD | Dépenses = 30.00 USD`);

  finances.effectuerVirement(contexte, {
    compteSourceId: caisse.id,
    compteDestinationId: banque.id,
    montant: Money.from("140.00", "USD"),
    dateMetier: "2026-03-15",
  });
  lignes.push(`9. Virement Caisse -> Banque          :  140.00 USD -> Caisse = 200.00 USD | Banque = 140.00 USD`);

  const soldeCaisse = finances.calculerSolde(contexte, caisse.id);
  const soldeBanque = finances.calculerSolde(contexte, banque.id);
  const totaux = finances.calculerTotauxOperations(contexte)[0];
  const etatEmprunt = finances.consulterObligation(contexte, emprunt.obligation.id);

  lignes.push("--- BILAN CALCULÉ PAR LE NOYAU ---");
  lignes.push(`Caisse Principale : ${soldeCaisse.solde.toString()} (Entrées ${soldeCaisse.totalEntrees.toString()} - Sorties ${soldeCaisse.totalSorties.toString()})`);
  lignes.push(`Banque            : ${soldeBanque.solde.toString()}`);
  lignes.push(`Total Trésorerie  : ${soldeCaisse.solde.plus(soldeBanque.solde).toString()}`);
  lignes.push(`Total Recettes    : ${totaux.totalRecettes.toString()}`);
  lignes.push(`Total Dépenses    : ${totaux.totalDepenses.toString()}`);
  lignes.push(`Résultat Net      : ${totaux.resultatNet.toString()}`);
  lignes.push(`Dette Emprunt     : ${etatEmprunt.resteDu.toString()} (sur ${etatEmprunt.principal.toString()})`);

  return lignes.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(executerDemo());
}
