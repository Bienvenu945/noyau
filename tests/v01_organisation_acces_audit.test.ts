import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUDIT_SCOPED_METHODS,
  type Clock,
  ConflictError,
  creerContexte,
  type IdGenerator,
  MemoryStore,
  NotFoundError,
  ORGANISATION_SCOPED_METHODS,
  OrganisationService,
  PermissionDeniedError,
  ValidationError,
} from "../src/noyau/index.js";

function creerEnvironnementTest() {
  let tick = Date.parse("2026-12-20T09:00:00.000Z");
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
  const service = new OrganisationService(store, store, { clock, idGenerator });

  // Deux organisations fictives de secteurs différents
  const orgA = service.bootstrapOrganisation({
    nom: "Association Soleil",
    secteur: "culture",
    identifiantAdmin: "amina@soleil.org",
    nomAdmin: "Amina Diallo",
  });

  const orgB = service.bootstrapOrganisation({
    nom: "Coopérative Horizon",
    secteur: "agriculture",
    identifiantAdmin: "bruno@horizon.coop",
    nomAdmin: "Bruno Mensah",
  });

  return { store, service, orgA, orgB };
}

function trouverRole(
  service: OrganisationService,
  ctx: ReturnType<typeof creerContexte>,
  nom: string,
) {
  const role = service.listerRoles(ctx).find((r) => r.nom === nom);
  assert.ok(role, `Le rôle ${nom} devrait exister`);
  return role;
}

test("amorcage cree organisation, 4 roles initiaux, administrateur et audit", () => {
  const { service, orgA } = creerEnvironnementTest();

  assert.equal(orgA.organisation.nom, "Association Soleil");
  assert.equal(orgA.organisation.secteur, "culture");
  assert.equal(orgA.roles.length, 4);
  assert.deepEqual(
    orgA.roles.map((r) => r.nom).sort(),
    ["administrateur", "gestionnaire", "lecteur", "tresorier"],
  );

  const audit = service.listerAudit(orgA.contexte);
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, "organisation.creee");
  assert.equal(audit[0].organisationId, orgA.organisation.id);
  assert.equal(audit[0].utilisateurId, orgA.utilisateur.id);
  assert.equal(audit[0].horodatage, "2026-12-20T09:00:00.000Z");
});

test("utilisateur multi-organisations applique le role du contexte actif", () => {
  const { service, orgA, orgB } = creerEnvironnementTest();
  const claire = service.creerUtilisateur("claire@exemple.org", "Claire Ndoye");

  const roleAdminA = trouverRole(service, orgA.contexte, "administrateur");
  const roleLecteurB = trouverRole(service, orgB.contexte, "lecteur");

  service.ajouterMembre(orgA.contexte, claire.id, roleAdminA.id);
  service.ajouterMembre(orgB.contexte, claire.id, roleLecteurB.id);

  const ctxA = service.ouvrirContexte(orgA.organisation.id, claire.id);
  const ctxB = service.ouvrirContexte(orgB.organisation.id, claire.id);

  assert.equal(service.listerOrganisationsUtilisateur(claire.id).length, 2);

  // Admin dans A : peut lire l'audit et modifier l'organisation
  assert.equal(service.modifierOrganisation(ctxA, { nom: "Association Soleil Plus" }).nom, "Association Soleil Plus");
  assert.ok(service.listerAudit(ctxA).length >= 2);

  // Lecteur dans B : peut lire B mais pas modifier B ni lire son audit
  assert.equal(service.lireOrganisation(ctxB).nom, "Coopérative Horizon");
  assert.throws(
    () => service.modifierOrganisation(ctxB, { nom: "Piratage" }),
    PermissionDeniedError,
  );
  assert.throws(() => service.listerAudit(ctxB), PermissionDeniedError);
});

test("refus par defaut selon les permissions fines des roles initiaux", () => {
  const { service, orgA } = creerEnvironnementTest();

  const uTres = service.creerUtilisateur("tres@soleil.org", "Tarek");
  const uGest = service.creerUtilisateur("gest@soleil.org", "Gaëlle");
  const uLect = service.creerUtilisateur("lect@soleil.org", "Léo");

  service.ajouterMembre(orgA.contexte, uTres.id, trouverRole(service, orgA.contexte, "tresorier").id);
  service.ajouterMembre(orgA.contexte, uGest.id, trouverRole(service, orgA.contexte, "gestionnaire").id);
  service.ajouterMembre(orgA.contexte, uLect.id, trouverRole(service, orgA.contexte, "lecteur").id);

  const ctxTres = service.ouvrirContexte(orgA.organisation.id, uTres.id);
  const ctxGest = service.ouvrirContexte(orgA.organisation.id, uGest.id);
  const ctxLect = service.ouvrirContexte(orgA.organisation.id, uLect.id);

  // Trésorier : finances.valider autorisé, acces.gerer refusé
  assert.ok(service.verifierPermission(ctxTres, "finances.valider").has("finances.valider"));
  assert.throws(() => service.verifierPermission(ctxTres, "acces.gerer"), PermissionDeniedError);

  // Gestionnaire : personnes.ecrire autorisé, finances.valider refusé
  assert.ok(service.verifierPermission(ctxGest, "personnes.ecrire").has("personnes.ecrire"));
  assert.throws(() => service.verifierPermission(ctxGest, "finances.valider"), PermissionDeniedError);

  // Lecteur : finances.lire autorisé, finances.ecrire et audit.lire refusés
  assert.ok(service.verifierPermission(ctxLect, "finances.lire").has("finances.lire"));
  assert.throws(() => service.verifierPermission(ctxLect, "finances.ecrire"), PermissionDeniedError);
  assert.throws(() => service.verifierPermission(ctxLect, "audit.lire"), PermissionDeniedError);
});

test("isolation stricte : l'organisation B n'obtient rien de l'organisation A", () => {
  const { store, service, orgA, orgB } = creerEnvironnementTest();
  const roleA = trouverRole(service, orgA.contexte, "tresorier");
  const adhesionA = orgA.adhesion;

  // Service : même erreur NotFoundError que pour un identifiant inexistant
  assert.throws(() => service.lireRole(orgB.contexte, roleA.id), NotFoundError);
  assert.throws(() => service.lireRole(orgB.contexte, "id-inexistant"), NotFoundError);
  assert.throws(() => service.lireMembre(orgB.contexte, adhesionA.id), NotFoundError);
  assert.throws(() => service.lireMembre(orgB.contexte, "id-inexistant"), NotFoundError);
  assert.throws(
    () => service.ajouterMembre(orgB.contexte, orgA.utilisateur.id, roleA.id),
    NotFoundError,
  );
  assert.throws(
    () => service.changerRoleMembre(orgB.contexte, adhesionA.id, trouverRole(service, orgB.contexte, "lecteur").id),
    NotFoundError,
  );
  assert.throws(() => service.retirerMembre(orgB.contexte, adhesionA.id), NotFoundError);
  assert.throws(
    () => service.desactiverUtilisateur(orgB.contexte, orgA.utilisateur.id),
    NotFoundError,
  );

  // Listes et totaux de B ne contiennent rien de A
  assert.equal(
    service.listerRoles(orgB.contexte).every((r) => r.organisationId === orgB.organisation.id),
    true,
  );
  assert.equal(
    service.listerMembres(orgB.contexte).every((m) => m.organisationId === orgB.organisation.id),
    true,
  );
  assert.equal(
    service.listerAudit(orgB.contexte).every((e) => e.organisationId === orgB.organisation.id),
    true,
  );

  // Stockage direct : renvoie null pour les IDs de A, et refuse d'écrire pour A avec le contexte B
  assert.equal(store.lireRole(orgB.contexte, roleA.id), null);
  assert.equal(store.lireAdhesion(orgB.contexte, adhesionA.id), null);
  assert.equal(store.lireUtilisateurDansOrganisation(orgB.contexte, orgA.utilisateur.id), null);
  assert.throws(
    () => store.enregistrerOrganisation(orgB.contexte, orgA.organisation),
    ValidationError,
  );
  assert.throws(() => store.enregistrerRole(orgB.contexte, roleA), ValidationError);
  assert.throws(() => store.enregistrerAdhesion(orgB.contexte, adhesionA), ValidationError);
  assert.throws(
    () => store.ajouterEntree(orgB.contexte, service.listerAudit(orgA.contexte)[0]),
    ValidationError,
  );

  // A ne peut pas ouvrir de contexte sur B sans adhésion
  assert.throws(
    () => service.ouvrirContexte(orgB.organisation.id, orgA.utilisateur.id),
    PermissionDeniedError,
  );
});

test("contrat de stockage : chaque methode metier exige un contexte valide en premier argument", () => {
  const { store } = creerEnvironnementTest();
  const contextesInvalides: unknown[] = [
    undefined,
    null,
    {},
    { organisationId: "", utilisateurId: "u-1" },
    { organisationId: "org-1", utilisateurId: "   " },
  ];

  const storeRecord = store as unknown as Record<string, (...args: unknown[]) => unknown>;

  for (const methodName of [...ORGANISATION_SCOPED_METHODS, ...AUDIT_SCOPED_METHODS]) {
    assert.equal(
      typeof storeRecord[methodName],
      "function",
      `La méthode de stockage ${methodName} doit exister.`,
    );
    for (const badCtx of contextesInvalides) {
      assert.throws(
        () => storeRecord[methodName](badCtx, "arg-secondaire"),
        ValidationError,
        `${methodName} doit rejeter un contexte invalide (${JSON.stringify(badCtx)}).`,
      );
    }
  }
});

test("unicite des noms de roles propre a chaque organisation", () => {
  const { service, orgA, orgB } = creerEnvironnementTest();

  const secA = service.creerRole(orgA.contexte, "Secrétaire", ["organisation.lire", "personnes.ecrire"]);
  const secB = service.creerRole(orgB.contexte, "Secrétaire", ["organisation.lire", "activites.ecrire"]);

  assert.notEqual(secA.id, secB.id);
  assert.throws(
    () => service.creerRole(orgA.contexte, "secrétaire", ["organisation.lire"]),
    ConflictError,
  );
});

test("escalade de privileges interdite : nul ne s'attribue des droits qu'il n'a pas", () => {
  const { service, orgA } = creerEnvironnementTest();
  const delegue = service.creerUtilisateur("delegue@soleil.org", "Denis");
  const cible = service.creerUtilisateur("cible@soleil.org", "Camille");

  const roleDelegue = service.creerRole(orgA.contexte, "Délégué accès", [
    "organisation.lire",
    "acces.lire",
    "acces.gerer",
  ]);
  service.ajouterMembre(orgA.contexte, delegue.id, roleDelegue.id);

  const ctxDelegue = service.ouvrirContexte(orgA.organisation.id, delegue.id);
  const roleTresorier = trouverRole(service, orgA.contexte, "tresorier");

  // Ne peut pas créer un rôle portant finances.valider qu'il ne détient pas
  assert.throws(
    () => service.creerRole(ctxDelegue, "Super", ["finances.valider"]),
    PermissionDeniedError,
  );
  // Ne peut pas attribuer le rôle trésorier qu'il ne couvre pas
  assert.throws(
    () => service.ajouterMembre(ctxDelegue, cible.id, roleTresorier.id),
    PermissionDeniedError,
  );
});

test("une organisation conserve toujours au moins un administrateur actif", () => {
  const { service, orgA } = creerEnvironnementTest();
  const roleLecteur = trouverRole(service, orgA.contexte, "lecteur");
  const roleAdmin = trouverRole(service, orgA.contexte, "administrateur");

  // Seul admin : retrait, rétrogradation et désactivation refusés
  assert.throws(() => service.retirerMembre(orgA.contexte, orgA.adhesion.id), ValidationError);
  assert.throws(
    () => service.changerRoleMembre(orgA.contexte, orgA.adhesion.id, roleLecteur.id),
    ValidationError,
  );
  assert.throws(
    () => service.desactiverUtilisateur(orgA.contexte, orgA.utilisateur.id),
    ValidationError,
  );

  // Avec un second admin actif, le retrait du premier redevient autorisé
  const second = service.creerUtilisateur("admin2@soleil.org", "Salima");
  service.ajouterMembre(orgA.contexte, second.id, roleAdmin.id);
  const retiree = service.retirerMembre(orgA.contexte, orgA.adhesion.id);
  assert.equal(retiree.active, false);
});

test("adhesion retiree ou compte desactive coupe l'acces immediatement", () => {
  const { service, orgA } = creerEnvironnementTest();
  const roleLecteur = trouverRole(service, orgA.contexte, "lecteur");

  const mem1 = service.creerUtilisateur("m1@soleil.org", "Moussa");
  const adh1 = service.ajouterMembre(orgA.contexte, mem1.id, roleLecteur.id);
  const ctx1 = service.ouvrirContexte(orgA.organisation.id, mem1.id);

  assert.equal(service.lireOrganisation(ctx1).nom, "Association Soleil");
  service.retirerMembre(orgA.contexte, adh1.id);
  assert.throws(() => service.lireOrganisation(ctx1), PermissionDeniedError);
  assert.throws(
    () => service.ouvrirContexte(orgA.organisation.id, mem1.id),
    PermissionDeniedError,
  );

  const mem2 = service.creerUtilisateur("m2@soleil.org", "Nadia");
  service.ajouterMembre(orgA.contexte, mem2.id, roleLecteur.id);
  const ctx2 = service.ouvrirContexte(orgA.organisation.id, mem2.id);

  assert.equal(service.lireOrganisation(ctx2).nom, "Association Soleil");
  service.desactiverUtilisateur(orgA.contexte, mem2.id);
  assert.throws(() => service.lireOrganisation(ctx2), PermissionDeniedError);
  assert.throws(
    () => service.ouvrirContexte(orgA.organisation.id, mem2.id),
    PermissionDeniedError,
  );
});

test("journal d'audit trace chaque action sensible avec horodatage injecte", () => {
  const { service, orgA } = creerEnvironnementTest();
  const mem = service.creerUtilisateur("audite@soleil.org", "Omar");
  const role = service.creerRole(orgA.contexte, "Observateur", ["organisation.lire"]);
  const adh = service.ajouterMembre(orgA.contexte, mem.id, role.id);
  const roleLecteur = trouverRole(service, orgA.contexte, "lecteur");
  service.changerRoleMembre(orgA.contexte, adh.id, roleLecteur.id);
  service.desactiverUtilisateur(orgA.contexte, mem.id);
  service.retirerMembre(orgA.contexte, adh.id);

  const actions = service.listerAudit(orgA.contexte).map((e) => e.action);
  assert.deepEqual(actions, [
    "organisation.creee",
    "role.cree",
    "membre.ajoute",
    "membre.role_modifie",
    "utilisateur.desactive",
    "membre.retire",
  ]);
});

test("stockage refuse l'ecrasement d'une entite d'une autre organisation via un id existant", () => {
  const { store, service, orgA, orgB } = creerEnvironnementTest();
  const roleA = trouverRole(service, orgA.contexte, "tresorier");
  const adhesionA = orgA.adhesion;

  assert.throws(
    () =>
      store.enregistrerRole(orgB.contexte, {
        ...roleA,
        organisationId: orgB.organisation.id,
        nom: "Piraté",
      }),
    ValidationError,
  );
  assert.equal(service.lireRole(orgA.contexte, roleA.id).nom, "tresorier");

  assert.throws(
    () =>
      store.enregistrerAdhesion(orgB.contexte, {
        ...adhesionA,
        organisationId: orgB.organisation.id,
        active: false,
      }),
    ValidationError,
  );
  assert.equal(service.lireMembre(orgA.contexte, adhesionA.id).active, true);
});

test("delegue acces partiel ne peut ni retrograder ni retirer ni desactiver un administrateur complet", () => {
  const { service, orgA } = creerEnvironnementTest();
  const delegue = service.creerUtilisateur("delegue2@soleil.org", "Dina");
  const roleDelegue = service.creerRole(orgA.contexte, "Délégué restreint", [
    "organisation.lire",
    "acces.lire",
    "acces.gerer",
  ]);
  service.ajouterMembre(orgA.contexte, delegue.id, roleDelegue.id);
  const ctxDelegue = service.ouvrirContexte(orgA.organisation.id, delegue.id);
  const roleLecteur = trouverRole(service, orgA.contexte, "lecteur");

  assert.throws(
    () => service.changerRoleMembre(ctxDelegue, orgA.adhesion.id, roleLecteur.id),
    PermissionDeniedError,
  );
  assert.throws(
    () => service.retirerMembre(ctxDelegue, orgA.adhesion.id),
    PermissionDeniedError,
  );
  assert.throws(
    () => service.desactiverUtilisateur(ctxDelegue, orgA.utilisateur.id),
    PermissionDeniedError,
  );
});

test("l'organisation B ne peut pas desactiver globalement un compte actif dans l'organisation A", () => {
  const { service, orgA, orgB } = creerEnvironnementTest();
  const roleLecteurB = trouverRole(service, orgB.contexte, "lecteur");
  service.ajouterMembre(orgB.contexte, orgA.utilisateur.id, roleLecteurB.id);

  assert.throws(
    () => service.desactiverUtilisateur(orgB.contexte, orgA.utilisateur.id),
    PermissionDeniedError,
  );
  // L'administratrice de A conserve pleinement son accès
  assert.equal(service.lireOrganisation(orgA.contexte).nom, "Association Soleil");
});

test("l'organisation B ne peut pas desactiver un ancien membre deja retire", () => {
  const { service, orgB } = creerEnvironnementTest();
  const roleLecteurB = trouverRole(service, orgB.contexte, "lecteur");
  const ancien = service.creerUtilisateur("ancien@horizon.coop", "Henri");
  const adh = service.ajouterMembre(orgB.contexte, ancien.id, roleLecteurB.id);
  service.retirerMembre(orgB.contexte, adh.id);

  assert.throws(
    () => service.desactiverUtilisateur(orgB.contexte, ancien.id),
    NotFoundError,
  );
});

test("cas limites : double retrait, double ajout, role modifie apres retrait, permission inconnue", () => {
  const { service, orgA } = creerEnvironnementTest();
  const roleLecteur = trouverRole(service, orgA.contexte, "lecteur");
  const roleTresorier = trouverRole(service, orgA.contexte, "tresorier");
  const membre = service.creerUtilisateur("limite@soleil.org", "Lina");

  const adh = service.ajouterMembre(orgA.contexte, membre.id, roleLecteur.id);
  assert.throws(
    () => service.ajouterMembre(orgA.contexte, membre.id, roleLecteur.id),
    ConflictError,
  );

  service.retirerMembre(orgA.contexte, adh.id);
  assert.throws(() => service.retirerMembre(orgA.contexte, adh.id), NotFoundError);
  assert.throws(
    () => service.changerRoleMembre(orgA.contexte, adh.id, roleTresorier.id),
    NotFoundError,
  );

  assert.throws(
    () =>
      service.creerRole(orgA.contexte, "Invalide", [
        "permission.inexistante" as unknown as "organisation.lire",
      ]),
    ValidationError,
  );
});

