import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type Clock,
  ConflictError,
  type IdGenerator,
  MemoryStore,
  NotFoundError,
  OrganisationService,
  PERSONNES_SCOPED_METHODS,
  PermissionDeniedError,
  PersonnesService,
  ValidationError,
} from "../src/noyau/index.js";

function creerEnvironnementV02() {
  let tick = Date.parse("2026-12-20T10:00:00.000Z");
  let seq = 0;

  const clock: Clock = {
    now: () => {
      const d = new Date(tick);
      tick += 60_000;
      return d;
    },
  };

  const idGenerator: IdGenerator = {
    nextId: () => {
      seq += 1;
      return `id-${seq}`;
    },
  };

  const store = new MemoryStore();
  const orgService = new OrganisationService(store, store, { clock, idGenerator });
  const personnesService = new PersonnesService(store, store, orgService, {
    clock,
    idGenerator,
  });

  // Deux organisations fictives de secteurs différents
  const orgA = orgService.bootstrapOrganisation({
    nom: "Association Soleil",
    secteur: "culture",
    identifiantAdmin: "amina@soleil.org",
    nomAdmin: "Amina Diallo",
  });

  const orgB = orgService.bootstrapOrganisation({
    nom: "Coopérative Horizon",
    secteur: "agriculture",
    identifiantAdmin: "bruno@horizon.coop",
    nomAdmin: "Bruno Mensah",
  });

  return { store, orgService, personnesService, orgA, orgB };
}

test("deux organisations de secteurs differents se configurent sans changer le code", () => {
  const { personnesService, orgA, orgB } = creerEnvironnementV02();

  // Vocabulaire par défaut avant personnalisation
  const defautA = personnesService.lireVocabulaire(orgA.contexte);
  assert.equal(defautA.personneSingulier, "personne");
  assert.equal(defautA.uniteSingulier, "unité");

  // Org A : association culturelle -> membres & ateliers
  const vocabA = personnesService.configurerVocabulaire(orgA.contexte, {
    personneSingulier: "membre",
    personnePluriel: "membres",
    uniteSingulier: "atelier",
    unitePluriel: "ateliers",
  });
  assert.equal(vocabA.personneSingulier, "membre");
  assert.equal(vocabA.unitePluriel, "ateliers");

  const typeA = personnesService.creerTypePersonne(orgA.contexte, "Adhérent");
  const statutA = personnesService.creerStatutPersonne(orgA.contexte, "À jour");
  const atelierChorale = personnesService.creerUnite(orgA.contexte, {
    nom: "Chorale",
    typeUnite: "atelier",
  });

  const ficheA = personnesService.creerPersonne(orgA.contexte, {
    reference: "SOL-001",
    nom: "Koffi",
    prenom: "Sébastien",
    typeId: typeA.id,
    statutId: statutA.id,
    uniteIds: [atelierChorale.id],
    attributs: { instrument: "guitare", cotisationAnnuelle: true },
  });

  // Org B : coopérative agricole -> bénéficiaires / employés & sections
  const vocabB = personnesService.configurerVocabulaire(orgB.contexte, {
    personneSingulier: "bénéficiaire",
    personnePluriel: "bénéficiaires",
    uniteSingulier: "section",
    unitePluriel: "sections",
  });
  assert.equal(vocabB.personneSingulier, "bénéficiaire");
  assert.equal(vocabB.uniteSingulier, "section");

  // Mêmes codes/noms possibles dans B sans conflit avec A
  const typeB = personnesService.creerTypePersonne(orgB.contexte, "Adhérent");
  const statutB = personnesService.creerStatutPersonne(orgB.contexte, "À jour");
  const sectionNord = personnesService.creerUnite(orgB.contexte, {
    nom: "Chorale",
    typeUnite: "section",
  });

  const ficheB = personnesService.creerPersonne(orgB.contexte, {
    reference: "SOL-001",
    nom: "Traoré",
    prenom: "Mariam",
    typeId: typeB.id,
    statutId: statutB.id,
    uniteIds: [sectionNord.id],
    attributs: { parcelleHectares: 4 },
  });

  assert.equal(ficheA.organisationId, orgA.organisation.id);
  assert.equal(ficheB.organisationId, orgB.organisation.id);
  assert.equal(personnesService.listerPersonnes(orgA.contexte).length, 1);
  assert.equal(personnesService.listerPersonnes(orgB.contexte).length, 1);
  assert.equal(personnesService.lireVocabulaire(orgA.contexte).personneSingulier, "membre");
  assert.equal(personnesService.lireVocabulaire(orgB.contexte).personneSingulier, "bénéficiaire");
});

test("hierarchie d'unites, rattachement multiple et filtrage", () => {
  const { personnesService, orgA } = creerEnvironnementV02();

  const typeMembre = personnesService.creerTypePersonne(orgA.contexte, "Bénévole");
  const statutActif = personnesService.creerStatutPersonne(orgA.contexte, "Actif");

  const poleMusique = personnesService.creerUnite(orgA.contexte, {
    nom: "Pôle Musique",
    typeUnite: "pôle",
  });
  const atelierPercu = personnesService.creerUnite(orgA.contexte, {
    nom: "Atelier Percussions",
    typeUnite: "atelier",
    parentId: poleMusique.id,
  });
  const atelierDanse = personnesService.creerUnite(orgA.contexte, {
    nom: "Atelier Danse",
    typeUnite: "atelier",
  });

  const p1 = personnesService.creerPersonne(orgA.contexte, {
    nom: "Bamba",
    prenom: "Aïcha",
    typeId: typeMembre.id,
    statutId: statutActif.id,
    uniteIds: [atelierPercu.id, atelierDanse.id],
  });
  const p2 = personnesService.creerPersonne(orgA.contexte, {
    nom: "Diop",
    prenom: "Mamadou",
    typeId: typeMembre.id,
    statutId: statutActif.id,
    uniteIds: [atelierDanse.id],
  });

  assert.equal(atelierPercu.parentId, poleMusique.id);
  assert.deepEqual(p1.uniteIds, [atelierPercu.id, atelierDanse.id]);
  assert.equal(
    personnesService.listerPersonnes(orgA.contexte, { uniteId: atelierPercu.id }).length,
    1,
  );
  assert.equal(
    personnesService.listerPersonnes(orgA.contexte, { uniteId: atelierDanse.id }).length,
    2,
  );
  assert.equal(
    personnesService.listerPersonnes(orgA.contexte, { recherche: "bamba" })[0].id,
    p1.id,
  );
  assert.equal(p2.reference, null);

  // Cycle interdit : parentId = descendant ou soi-même
  assert.throws(
    () => personnesService.modifierUnite(orgA.contexte, poleMusique.id, { parentId: poleMusique.id }),
    ValidationError,
  );
  assert.throws(
    () => personnesService.modifierUnite(orgA.contexte, poleMusique.id, { parentId: atelierPercu.id }),
    ValidationError,
  );
});

test("archivage et reactivation de personne et d'unite", () => {
  const { personnesService, orgA } = creerEnvironnementV02();

  const type = personnesService.creerTypePersonne(orgA.contexte, "Élève");
  const statut = personnesService.creerStatutPersonne(orgA.contexte, "Inscrit");
  const parent = personnesService.creerUnite(orgA.contexte, {
    nom: "Conservatoire",
    typeUnite: "section",
  });
  const classe = personnesService.creerUnite(orgA.contexte, {
    nom: "Classe A",
    typeUnite: "classe",
    parentId: parent.id,
  });

  const eleve = personnesService.creerPersonne(orgA.contexte, {
    nom: "Ndiaye",
    prenom: "Fatou",
    typeId: type.id,
    statutId: statut.id,
    uniteIds: [classe.id],
  });

  // Impossible d'archiver une unité ayant une unité enfant active
  assert.throws(
    () => personnesService.archiverUnite(orgA.contexte, parent.id),
    ValidationError,
  );

  // Archivage de l'élève : exclu par défaut des listes, modifiable seulement après réactivation
  const archivee = personnesService.archiverPersonne(orgA.contexte, eleve.id);
  assert.equal(archivee.archivee, true);
  assert.ok(archivee.archiveeLe !== null);

  assert.equal(personnesService.listerPersonnes(orgA.contexte).length, 0);
  assert.equal(
    personnesService.listerPersonnes(orgA.contexte, { inclureArchivees: true }).length,
    1,
  );

  assert.throws(
    () => personnesService.modifierPersonne(orgA.contexte, eleve.id, { nom: "Autre" }),
    ValidationError,
  );
  assert.throws(
    () => personnesService.archiverPersonne(orgA.contexte, eleve.id),
    ValidationError,
  );

  const reactivee = personnesService.reactiverPersonne(orgA.contexte, eleve.id);
  assert.equal(reactivee.archivee, false);
  assert.equal(reactivee.archiveeLe, null);
  assert.equal(
    personnesService.modifierPersonne(orgA.contexte, eleve.id, { nom: "Ndiaye-Fall" }).nom,
    "Ndiaye-Fall",
  );

  // Archivage d'unité bloque l'affectation et la modification jusqu'à réactivation
  const classeArchivee = personnesService.archiverUnite(orgA.contexte, classe.id);
  assert.equal(classeArchivee.archivee, true);
  assert.throws(
    () => personnesService.modifierUnite(orgA.contexte, classe.id, { nom: "Classe B" }),
    ValidationError,
  );
  assert.throws(
    () =>
      personnesService.creerPersonne(orgA.contexte, {
        nom: "Sarr",
        typeId: type.id,
        statutId: statut.id,
        uniteIds: [classe.id],
      }),
    ValidationError,
  );

  personnesService.reactiverUnite(orgA.contexte, classe.id);
  assert.equal(
    personnesService.modifierUnite(orgA.contexte, classe.id, { nom: "Classe A1" }).nom,
    "Classe A1",
  );
});

test("permissions personnes : lecteur lit uniquement, gestionnaire ecrit, vocabulaire reserve admin", () => {
  const { orgService, personnesService, orgA } = creerEnvironnementV02();

  const roleLecteur = orgService.listerRoles(orgA.contexte).find((r) => r.nom === "lecteur")!;
  const roleGestionnaire = orgService
    .listerRoles(orgA.contexte)
    .find((r) => r.nom === "gestionnaire")!;

  const uLect = orgService.creerUtilisateur("lect@soleil.org", "Léo");
  const uGest = orgService.creerUtilisateur("gest@soleil.org", "Gaëlle");
  orgService.ajouterMembre(orgA.contexte, uLect.id, roleLecteur.id);
  orgService.ajouterMembre(orgA.contexte, uGest.id, roleGestionnaire.id);

  const ctxLect = orgService.ouvrirContexte(orgA.organisation.id, uLect.id);
  const ctxGest = orgService.ouvrirContexte(orgA.organisation.id, uGest.id);

  // Gestionnaire peut créer types/statuts/unités/personnes, mais pas modifier le vocabulaire d'organisation
  assert.throws(
    () =>
      personnesService.configurerVocabulaire(ctxGest, {
        personneSingulier: "employé",
      }),
    PermissionDeniedError,
  );
  const typeEmp = personnesService.creerTypePersonne(ctxGest, "Employé");
  const statutEmp = personnesService.creerStatutPersonne(ctxGest, "En poste");
  const p = personnesService.creerPersonne(ctxGest, {
    nom: "Koné",
    typeId: typeEmp.id,
    statutId: statutEmp.id,
  });

  // Lecteur peut lire et lister, mais aucune écriture
  assert.equal(personnesService.lirePersonne(ctxLect, p.id).nom, "Koné");
  assert.equal(personnesService.lireVocabulaire(ctxLect).personneSingulier, "personne");
  assert.throws(
    () => personnesService.creerTypePersonne(ctxLect, "Interdit"),
    PermissionDeniedError,
  );
  assert.throws(
    () =>
      personnesService.creerPersonne(ctxLect, {
        nom: "Interdit",
        typeId: typeEmp.id,
        statutId: statutEmp.id,
      }),
    PermissionDeniedError,
  );
  assert.throws(
    () => personnesService.archiverPersonne(ctxLect, p.id),
    PermissionDeniedError,
  );
});

test("isolation stricte V0.2 : l'organisation B n'obtient ni ne reference rien de A", () => {
  const { store, personnesService, orgA, orgB } = creerEnvironnementV02();

  const typeA = personnesService.creerTypePersonne(orgA.contexte, "Type A");
  const statutA = personnesService.creerStatutPersonne(orgA.contexte, "Statut A");
  const uniteA = personnesService.creerUnite(orgA.contexte, {
    nom: "Unité A",
    typeUnite: "équipe",
  });
  const personneA = personnesService.creerPersonne(orgA.contexte, {
    reference: "REF-A",
    nom: "Secret A",
    typeId: typeA.id,
    statutId: statutA.id,
    uniteIds: [uniteA.id],
  });

  const typeB = personnesService.creerTypePersonne(orgB.contexte, "Type B");
  const statutB = personnesService.creerStatutPersonne(orgB.contexte, "Statut B");

  // Lectures et mutations inter-organisations répondent NotFoundError
  assert.throws(() => personnesService.lirePersonne(orgB.contexte, personneA.id), NotFoundError);
  assert.throws(() => personnesService.lireUnite(orgB.contexte, uniteA.id), NotFoundError);
  assert.throws(
    () => personnesService.modifierPersonne(orgB.contexte, personneA.id, { nom: "X" }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.archiverPersonne(orgB.contexte, personneA.id),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.archiverUnite(orgB.contexte, uniteA.id),
    NotFoundError,
  );

  // Références croisées interdites (type, statut, unité ou parent d'une autre organisation)
  assert.throws(
    () =>
      personnesService.creerPersonne(orgB.contexte, {
        nom: "Croisé",
        typeId: typeA.id,
        statutId: statutB.id,
      }),
    NotFoundError,
  );
  assert.throws(
    () =>
      personnesService.creerPersonne(orgB.contexte, {
        nom: "Croisé",
        typeId: typeB.id,
        statutId: statutA.id,
      }),
    NotFoundError,
  );
  assert.throws(
    () =>
      personnesService.creerPersonne(orgB.contexte, {
        nom: "Croisé",
        typeId: typeB.id,
        statutId: statutB.id,
        uniteIds: [uniteA.id],
      }),
    NotFoundError,
  );
  assert.throws(
    () =>
      personnesService.creerUnite(orgB.contexte, {
        nom: "Enfant croisé",
        typeUnite: "section",
        parentId: uniteA.id,
      }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.listerPersonnes(orgB.contexte, { uniteId: uniteA.id }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.listerPersonnes(orgB.contexte, { typeId: typeA.id }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.listerPersonnes(orgB.contexte, { statutId: statutA.id }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.modifierTypePersonne(orgB.contexte, typeA.id, { nom: "Volé" }),
    NotFoundError,
  );
  assert.throws(
    () => personnesService.modifierStatutPersonne(orgB.contexte, statutA.id, { nom: "Volé" }),
    NotFoundError,
  );

  // Listes de B restent vides pour les objets de A
  assert.equal(personnesService.listerPersonnes(orgB.contexte).length, 0);
  assert.equal(personnesService.listerUnites(orgB.contexte).length, 0);

  // Stockage direct : refus d'écraser une fiche de A via le contexte de B
  assert.throws(
    () =>
      store.enregistrerPersonne(orgB.contexte, {
        ...personneA,
        organisationId: orgB.organisation.id,
        nom: "Écrasé",
      }),
    ValidationError,
  );
  assert.equal(personnesService.lirePersonne(orgA.contexte, personneA.id).nom, "Secret A");
});

test("contrat de stockage personnes : chaque methode metier exige un contexte valide", () => {
  const { store } = creerEnvironnementV02();
  const contextesInvalides: unknown[] = [
    undefined,
    null,
    {},
    { organisationId: "", utilisateurId: "u-1" },
    { organisationId: "org-1", utilisateurId: "   " },
  ];

  const storeRecord = store as unknown as Record<string, (...args: unknown[]) => unknown>;

  for (const methodName of PERSONNES_SCOPED_METHODS) {
    assert.equal(
      typeof storeRecord[methodName],
      "function",
      `La méthode de stockage ${methodName} doit exister.`,
    );
    for (const badCtx of contextesInvalides) {
      assert.throws(
        () => storeRecord[methodName](badCtx, "arg-secondaire"),
        ValidationError,
        `${methodName} doit rejeter un contexte invalide.`,
      );
    }
  }
});

test("unicités et validations V0.2 : doublons et types/statuts desactives refuses, audit trace", () => {
  const { orgService, personnesService, orgA } = creerEnvironnementV02();

  const type = personnesService.creerTypePersonne(orgA.contexte, "Employé");
  assert.throws(
    () => personnesService.creerTypePersonne(orgA.contexte, "employé"),
    ConflictError,
  );

  const statut = personnesService.creerStatutPersonne(orgA.contexte, "Actif");
  assert.throws(
    () => personnesService.creerStatutPersonne(orgA.contexte, "ACTIF"),
    ConflictError,
  );

  personnesService.creerUnite(orgA.contexte, { nom: "Siège", typeUnite: "bureau" });
  assert.throws(
    () => personnesService.creerUnite(orgA.contexte, { nom: "siège", typeUnite: "bureau" }),
    ConflictError,
  );

  personnesService.creerPersonne(orgA.contexte, {
    reference: "EMP-1",
    nom: "Diallo",
    typeId: type.id,
    statutId: statut.id,
  });
  assert.throws(
    () =>
      personnesService.creerPersonne(orgA.contexte, {
        reference: "emp-1",
        nom: "Autre",
        typeId: type.id,
        statutId: statut.id,
      }),
    ConflictError,
  );

  // Désactiver un type ou statut empêche de créer une nouvelle fiche avec
  personnesService.modifierTypePersonne(orgA.contexte, type.id, { actif: false });
  assert.throws(
    () =>
      personnesService.creerPersonne(orgA.contexte, {
        nom: "Bloqué",
        typeId: type.id,
        statutId: statut.id,
      }),
    ValidationError,
  );

  const actions = orgService.listerAudit(orgA.contexte).map((e) => e.action);
  assert.ok(actions.includes("personne_type.cree"));
  assert.ok(actions.includes("personne_statut.cree"));
  assert.ok(actions.includes("unite.creee"));
  assert.ok(actions.includes("personne.creee"));
  assert.ok(actions.includes("personne_type.modifie"));
});
