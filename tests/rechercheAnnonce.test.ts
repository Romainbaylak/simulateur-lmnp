import test from "node:test";
import assert from "node:assert/strict";
import { fichePublique, verifierRecherche, rechercherAnnonce } from "../lib/rechercheAnnonce";

const url = "https://www.pap.fr/annonces/appartement-paris-12e-75012-r465203256";
const annonce = { url, source: "PAP" };
const fiche = { prix: 548000, surface: 63, ville: "Paris 12e", codePostal: "75012",
  extrait: "Appartement 3 pièces 63 m² Paris 12e (75012) 548 000 €" };
const resultat = (lien = url, donnees = fiche) => ({
  status: "completed", output: [
    { type: "web_search_call", status: "completed" },
    { type: "message", content: [{ type: "output_text", text: JSON.stringify(donnees) + "\n[Source](" + url + ")",
      annotations: lien ? [{ type: "url_citation", url: lien }] : [] }] },
  ],
});

test("Lien public sans identifiants de partage ni paramètres de redirection", () => {
  for (const lien of [url, "https://www.seloger.com/annonce/achat/paris-75/paris-75000/26VW7C9R32V4",
    "https://www.seloger.com/annonces/achat/appartement/nantes-44/123456789.htm",
    "https://www.leboncoin.fr/ad/ventes_immobilieres/3333975396"]) {
    const cible = fichePublique(lien + "?token=secret#contact");
    assert.ok(cible);
    assert.ok(!cible.url.includes("secret"));
    assert.equal(fichePublique(cible.url)?.url, cible.url);
  }
  for (const lien of ["https://www.pap.fr/annonce/vente-appartements-paris-75-g439",
    "https://www.seloger.com/recherche/paris-75000", "https://www.leboncoin.fr/ad/locations/3333975396",
    "https://exemple.fr/123456", "http://127.0.0.1"]) assert.equal(fichePublique(lien), null);
});

test("La citation de la fiche exacte et les montants concordent", () => {
  const rep = verifierRecherche(resultat(url + "?utm_source=test"), url, annonce);
  assert.equal(rep.etat, "confirmee");
  assert.equal(rep.annonce?.villeKey, "paris-12");
  assert.equal(rep.annonce?.prix, 548000);
  assert.equal(rep.annonce?.pieces, 3);
  assert.ok(rep.annonce?.sourceWeb);
});

test("Le texte du modèle seul, les annonces voisines et les réponses tronquées sont refusés", () => {
  for (const r of [resultat(""), resultat(url + "1"), resultat("https://www.pap.fr/"),
    { ...resultat(), status: "incomplete" }, { ...resultat(), output: resultat().output.slice(1) },
    resultat(url, { ...fiche, prix: 560000 }), resultat(url, { ...fiche, surface: 62 }),
    resultat(url, { ...fiche, ville: "Lille", codePostal: "59000", extrait: "Appartement Lille 59000 63 m² 548 000 €" }),
    resultat(url, { ...fiche, extrait: "Appartement Paris 12e 75012 63 m²" }),
  ]) assert.equal(verifierRecherche(r, url, annonce).annonce, undefined);
  assert.equal(verifierRecherche(resultat(), url, { ...annonce, prix: 321000 }).etat, "contradiction");
});

test("Une seule requête payante pour les doublons simultanés et les lectures en cache", async t => {
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  process.env.OPENAI_API_KEY = "test-fictif";
  const requetes: RequestInit[] = [];
  t.mock.method(globalThis, "fetch", async (_u: string, opts: RequestInit) => {
    requetes.push(opts);
    return Response.json(resultat());
  });
  const recherche = (lien: string) => rechercherAnnonce(lien, annonce, 8000);
  const reponses = await Promise.all([recherche(url), recherche(url + "?tracking=secret")]);
  assert.ok(reponses.every(r => r.etat === "confirmee"));
  assert.equal((await recherche(url)).etat, "confirmee");
  assert.equal((await recherche(url)).annonce?.prix, fiche.prix);
  assert.equal(requetes.length, 1);
  const body = JSON.parse(String(requetes[0].body));
  assert.equal(body.model, "gpt-5.4-nano");
  assert.equal(body.store, false);
  assert.equal(body.max_tool_calls, 2);
  assert.deepEqual(body.tools[0].filters.allowed_domains, ["pap.fr"]);
  assert.ok(!body.input.includes("secret"));
});

test("Charges et taxe uniquement avec un extrait explicite, loyer seulement hors charges", () => {
  const pour = (frais: string) => {
    const rep = resultat();
    rep.output[1].content![0].text = JSON.stringify({ ...fiche, frais });
    return verifierRecherche(rep, url, annonce).annonce!;
  };
  const pap = pour("Charges mensuelles 250€ Taxe foncière 1317€");
  assert.equal(pap.chargesCoproMensuelles, 250);
  assert.equal(pap.taxeFonciere, 1317);
  assert.equal(pour("Charges de copropriété 1 368 €/an").chargesCoproMensuelles, 114);
  assert.equal(pour("Charges de copropriété 950 €").chargesCoproMensuelles, undefined);
  assert.equal(pour("Estimation des charges annuelles 1050 €").chargesCoproMensuelles, undefined);
  assert.equal(pour("Loyer mensuel 790 € hors charges").loyerMensuel, 790);
  assert.equal(pour("Loyer mensuel 790 € charges comprises").loyerMensuel, undefined);
});

test("Une référence à cinq chiffres ne contredit plus la fiche exacte citée", () => {
  const lien = "https://www.bellesdemeures.com/annonces/vente/tt-2-tb-1-pl-48254/288060191/?geoId=AD08FR31096&postalCode=75015";
  const bien = { prix: 1248000, surface: 106.06, ville: "Paris 15e", codePostal: "75015",
    extrait: "Appartement 5 pièces 106,06 m² Paris 15e (75015) 1 248 000 €" };
  const citation = lien.split("?")[0];
  const connue = { url: lien, source: "Belles Demeures" };
  const rep = verifierRecherche(resultat(citation, bien), lien, connue);
  assert.equal(rep.etat, "confirmee");
  assert.deepEqual([rep.annonce?.codePostal, rep.annonce?.villeKey], ["75015", "paris-15"]);
  assert.equal(verifierRecherche(resultat(citation, bien), lien, { ...connue, codePostal: "75018" }).etat, "contradiction");
  assert.equal(verifierRecherche(resultat(citation.replace("288060191", "288060192"), bien), lien, connue).etat, "sans_source");
  const agence = "https://www.orpi.com/vente/ref-69002/123456789";
  assert.equal(verifierRecherche(resultat(agence, bien), agence, { url: agence, source: "Orpi" }).etat, "confirmee");
});

test("Une source unique de l’outil atteste la fiche même si la citation manque dans la réponse", () => {
  function web(sources: string[]) {
    const rep = resultat("");
    Object.assign(rep.output[0], { action: { sources: sources.map(url => ({ type: "url", url })) } });
    return verifierRecherche(rep, url, annonce);
  }
  assert.equal(web([url]).etat, "confirmee");
  assert.equal(web([url, url + "1"]).etat, "sans_source");
  assert.equal(web([]).etat, "sans_source");
});

test("Lecture du titre décimal Belles Demeures avec formatage et citation en fin de ligne", () => {
  const cible = "https://www.bellesdemeures.com/annonces/vente/tt-2-tb-1-pl-48515/291336823/";
  const rep = resultat(cible);
  const verifier = (surface: string) => {
    rep.output[1].content![0].text = "```json\n" + JSON.stringify({
      ville: "Paris 16ème", surface, prix: "1 750 000 €", codePostal: null,
      extrait: "Appartement à vendre à Paris 16ème | 1 750 000 € | 6 pièces | 156,48 m²",
    }, null, 2) + "\n``` [Source](" + cible + ")";
    return verifierRecherche(rep, cible, { source: "Belles Demeures", url: cible });
  };
  assert.equal(verifier("156,48 m²").annonce?.surface, 156.48);
  assert.equal(verifier("156,84 m²").etat, "contradiction");
});

test("Le titre cité de Belles Demeures fournit les chiffres sans double transcription", () => {
  const cible = "https://www.bellesdemeures.com/annonces/vente/tt-2-tb-1-pl-48515/291336823/";
  const rep = resultat(cible);
  rep.output[1].content![0].text = "TITRE | Appartement de luxe / penthouse à vendre à Paris 16ème | 1 750 000 € | 6 Pièces | 156,48 m² - Belles Demeures\nFRAIS | Charges de copropriété 1200 €/an";
  const connue = { source: "Belles Demeures", url: cible };
  const a = verifierRecherche(rep, cible, connue).annonce;
  assert.deepEqual([a?.prix, a?.surface, a?.villeKey, a?.chargesCoproMensuelles], [1750000, 156.48, "paris-16", 100]);
  assert.equal(verifierRecherche(rep, cible, { ...connue, surface: 165 }).etat, "contradiction");
  assert.equal(verifierRecherche(rep, cible.replace("291336823", "291336822"), connue).etat, "sans_source");
});

test("Une fiche vérifiée reste disponible sans recherche payante, sauf conflit ou expiration", async t => {
  const { memoriserFiche } = await import("../lib/rechercheAnnonce");
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, OPENAI_API_KEY: "" };
  const lien = "https://www.leboncoin.fr/ad/ventes_immobilieres/9876543210";
  const a = { url: lien + "?token=confidentiel", source: "Leboncoin", prix: 190000,
    surface: 35, villeLabel: "Nantes", description: "coordonnées du vendeur" };
  const chercher = (connue = annonce) => rechercherAnnonce(lien, connue, 8000);
  await memoriserFiche(a);
  const copie = await chercher();
  assert.ok(copie.luLe);
  assert.equal(copie.annonce?.url, lien);
  assert.equal(copie.annonce?.prix, 190000);
  assert.equal(copie.annonce?.description, undefined);
  const autre = { ...annonce, prix: 250000 };
  assert.equal((await chercher(autre)).annonce, undefined);
  await memoriserFiche(a, Date.now() - 86400001);
  assert.equal((await chercher()).annonce, undefined);
});

test("La grille web est partagée entre lots, chaque lot exact conserve ses décimales", async t => {
  const { memoriserFiche } = await import("../lib/rechercheAnnonce");
  const env = process.env;
  process.env = { ...env, OPENAI_API_KEY: "test-fictif" };
  t.after(() => { process.env = env; });
  const lien = "https://www.selogerneuf.com/annonces/neuf/programme/paris-75/345678901/";
  const fiche1 = lien + "?unitId=345678902";
  const fiche2 = lien + "?unitId=345678903";
  let appels = 0;
  t.mock.method(globalThis, "fetch", async () => {
    appels++;
    const rep = resultat(lien);
    rep.output[1].content![0].text = JSON.stringify({ adresse: "Paris 13ème 75013",
      lots: ["Appartement 4 pièces 990 000 € 78 m²", "Appartement 2 pièces 478 000 € 41 m²"] });
    return Response.json(rep);
  });
  const chercher = (u: string) => rechercherAnnonce(u, { source: "SeLoger Neuf", url: u }, 8000);
  assert.equal((await chercher(fiche1)).lots?.length, 2);
  assert.equal((await chercher(fiche2)).lots?.length, 2);
  await memoriserFiche({ source: "SeLoger Neuf", villeLabel: "Paris 13e", url: fiche1, prix: 990000, surface: 78.4 });
  assert.equal((await chercher(fiche1)).annonce?.surface, 78.4);
  assert.equal((await chercher(fiche2)).annonce, undefined);
  assert.equal(appels, 1);
});

test("Les recherches distinctes continuent au-delà des anciens plafonds par visiteur et par jour", async t => {
  const env = process.env;
  process.env = { ...env, OPENAI_API_KEY: "test-fictif", ANNONCE_IA_LIMITE_JOUR: "0" };
  t.after(() => { process.env = env; });
  let appels = 0;
  t.mock.method(globalThis, "fetch", async (_u: string, opts: RequestInit) => {
    appels++;
    return Response.json(resultat(JSON.parse(String(opts.body)).input));
  });
  for (let i = 0; i < 30; i++) {
    const lien = url + "3" + i;
    const rep = await rechercherAnnonce(lien, { ...annonce, url: lien }, 8000);
    assert.equal(rep.etat, "confirmee");
    assert.equal(rep.annonce?.url, lien);
  }
  assert.equal(appels, 30);
});

test("Un échec de vérification peut être retenté immédiatement", async t => {
  const env = process.env;
  process.env = { ...env, OPENAI_API_KEY: "test-fictif" };
  t.after(() => { process.env = env; });
  const lien = url + "777";
  let appels = 0;
  t.mock.method(globalThis, "fetch", async () => Response.json(resultat(++appels === 1 ? "" : lien)));
  const chercher = () => rechercherAnnonce(lien, { ...annonce, url: lien }, 8000);
  assert.equal((await chercher()).etat, "sans_source");
  assert.equal((await chercher()).etat, "confirmee");
  assert.equal((await chercher()).etat, "confirmee");
  assert.equal(appels, 2);
});
