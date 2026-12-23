import test from "node:test";
import assert from "node:assert/strict";
import { completerAnnonce, fourchetteLoyer } from "../lib/estimations";
import { chargerProfilCompte, effacerProfilCompte, PROFIL_DEFAUT, sauvegarderProfil } from "../lib/profilInvestisseur";

const bien = { source: "Texte collé", url: "", prix: 200000, surface: 50, villeKey: "paris-12", villeLabel: "Paris 12e" };

test("Le détail des estimations distingue les montants repris de l’annonce", () => {
  const { champs, estimations } = completerAnnonce({ ...bien, chargesCoproMensuelles: 90, loyerMensuel: 890 });
  assert.equal(champs.chargesCopro, "1080");
  assert.equal(champs.loyer, "890");
  assert.equal(champs.taxeFonciere, "550");
  assert.deepEqual(estimations.map(e => e.champ).sort(), [
    "assurancePNO", "comptabilite", "notaire", "taxeFonciere",
  ]);
  for (const e of estimations) assert.equal(e.valeur, champs[e.champ]);
});

test("Sans surface, le détail indique la part du prix retenue et laisse le loyer à compléter", () => {
  const { champs, estimations } = completerAnnonce({ ...bien, surface: undefined });
  assert.equal(champs.loyer, undefined);
  assert.equal(champs.taxeFonciere, "1400");
  assert.match(estimations.find(e => e.champ === "taxeFonciere")!.methode, /0,7 % du prix/);
});

test("Le profil connecté se recharge via la session, sans envoyer d’identifiant ni d’e-mail", async t => {
  const profil = { ...PROFIL_DEFAUT, apport: "22000", tmi: 11 as const };
  const requetes: [unknown, RequestInit | undefined][] = [];
  t.mock.method(globalThis, "fetch", async (url: unknown, init?: RequestInit) => {
    requetes.push([url, init]);
    return Response.json(init?.method ? { ok: true } : { profil });
  });
  assert.equal(await sauvegarderProfil({ ...profil, email: "test@example.org" }, "compte"), true);
  assert.deepEqual(await chargerProfilCompte(), profil);
  assert.equal(await effacerProfilCompte(), true);
  assert.deepEqual(requetes.map(([url, init]) => [url, init?.method ?? "GET"]), [
    ["/api/profil", "POST"], ["/api/profil", "GET"], ["/api/profil", "DELETE"],
  ]);
  assert.deepEqual(JSON.parse(String(requetes[0][1]?.body)), { profil });
});

test("Un échec de sauvegarde ou de suppression ne peut pas être annoncé comme un succès", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Connexion requise" }, { status: 401 }));
  assert.equal(await sauvegarderProfil(PROFIL_DEFAUT, "compte"), false);
  assert.equal(await effacerProfilCompte(), false);
});

test("Le loyer retenu reste la médiane de la grille du meublé pour le logement", () => {
  const projet = { ...bien, villeKey: "paris-13", villeLabel: "Paris 13e", surface: 38.2 };
  assert.deepEqual(fourchetteLoyer(projet.villeKey, "ap", projet.surface), { bas: 760, median: 990, haut: 1300 });
  assert.equal(completerAnnonce(projet).champs.loyer, "990");
  assert.equal(completerAnnonce({ ...projet, loyerMensuel: 880 }).champs.loyer, "880");
  assert.deepEqual(fourchetteLoyer(projet.villeKey, "ma", 100), { bas: 1600, median: 2100, haut: 2800 });
});

test("Pas de fourchette fabriquée sans grille ou surface exploitable", () => {
  assert.equal(fourchetteLoyer(undefined, "ap", 45), null);
  assert.equal(fourchetteLoyer("inconnue", "ap", 45), null);
  for (const surface of [0, -1, NaN, Infinity]) assert.equal(fourchetteLoyer("paris-13", "ap", surface), null);
});

test("Le mobilier et l’entretien restent à saisir, même pour un bien neuf avec plusieurs pièces", () => {
  for (const neuf of [false, true]) {
    const { champs } = completerAnnonce({ ...bien, neuf, pieces: 4 });
    assert.equal(champs.mobilier, undefined);
    assert.equal(champs.entretienCourant, undefined);
    assert.equal(champs.notaire, neuf ? "5000" : "15000");
  }
});
