import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../app/api/annonce/route";
import { parseAnnonce } from "../lib/parseAnnonce";
import { fichePublique, verifierRecherche } from "../lib/rechercheAnnonce";
import { completerAnnonce } from "../lib/estimations";

const url = "https://www.selogerneuf.com/annonces/neuf/programme/paris-75/123456789/";
const cible = url + "?unitId=222222222";
const etat = (props: unknown) => '<script id="__NEXT_DATA__">' + JSON.stringify({ props }) + "</script>";
const programme = (surface?: number) => etat({ initialReduxState: { detailsAnnonce: { annonce: {
  programId: "123456789", location: { city: { cityName: "Paris 13ème", zipCode: "75013" } },
  propertyTypes: [{ propertyTypeId: 1, propertiesByType: [
    { id: 111111111, rooms: 1, price: 250000, livingArea: 22 },
    { id: 222222222, rooms: 2, price: 470000, livingArea: surface, usableLivingArea: 54 },
  ] }],
} } } }) + "<main>Studio 22 m² à partir de 250 000 €</main>";

test("Chaque lot possède sa clé, son prix et sa surface habitable", () => {
  const lien = cible + "&tracking=prive#partage";
  assert.equal(fichePublique(lien)?.url, cible);
  const a = parseAnnonce(programme(38.2), lien);
  assert.deepEqual([a.prix, a.surface, a.pieces, a.villeKey], [470000, 38.2, 2, "paris-13"]);
  assert.equal(completerAnnonce(a).champs.notaire, "11750");
  assert.equal(parseAnnonce(programme(38.2), url + "?unitId=111111111").prix, 250000);
  for (const lien of [url, cible + "&unitId=111111111", cible.replace("123456789", "123456780"), url + "?unitId=333333333"]) {
    assert.equal(parseAnnonce(programme(38.2), lien).prix, undefined);
  }
  assert.equal(parseAnnonce(programme(), cible).prix, undefined);
});

test("Le texte d'un lot fonctionne même si le programme entier est inaccessible", async () => {
  async function lire(contenu: string) {
    return (await POST(new NextRequest("https://www.toutlmnp.fr/api/annonce", {
      method: "POST", body: JSON.stringify({ url: cible, contenu }),
    }))).json();
  }
  const extrait = "Paris 13e Appartement 2 pièces 470 000 € Soit 12 300 €/m² 38 m²";
  assert.equal((await lire(extrait)).annonce.surface, 38);
  assert.equal((await lire(extrait + " Studio 22 m² 250 000 €")).ok, false);
});

test("La citation d’un programme permet seulement le choix explicite parmi ses lots", () => {
  function preuves(source: string) {
    const donnees = { adresse: "Paris 13ème 75013", lots: [
      "Studio à partir de 250 000 €", "Appartement 2 pièces 470 000 € 38 m²", "Appartement 3 pièces 610 000 € 55 m²",
    ] };
    return verifierRecherche({ status: "completed", output: [
      { type: "web_search_call", status: "completed" },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify(donnees),
        annotations: [{ type: "url_citation", url: source }] }] },
    ] }, cible, { url: cible, source: "SeLoger Neuf" });
  }
  const choix = preuves(url.replace("paris-75", "paris-13eme-75"));
  assert.equal(choix.annonce, undefined);
  assert.deepEqual(choix.lots?.map(l => l.prix), [470000, 610000]);
  assert.equal(preuves(url.replace("123456789", "123456788")).etat, "sans_source");
});

test("Leboncoin conserve la ville hors observatoire et ignore les libellés de traduction", () => {
  const html = etat({ pageProps: { messages: { price: "Prix", location: "Adresse" }, ad: {
    price: [750000], subject: "Villa 7 pièces 137 m²", location: { city: "Vence", zipcode: "06140" },
    attributes: [{ key: "square", value: "137" }],
  } } });
  const a = parseAnnonce(html, "https://www.leboncoin.fr/ad/ventes_immobilieres/123456789");
  assert.deepEqual([a.villeLabel, a.codePostal, a.prix, a.surface], ["Vence", "06140", 750000, 137]);
});

test("Belles Demeures conserve l’adresse canonique avec www et la barre finale", () => {
  const lien = "https://www.bellesdemeures.com/annonces/vente/tt-2-tb-1-pl-48515/291336823/";
  assert.equal(fichePublique(lien + "#partage")?.url, lien);
  assert.equal(fichePublique(lien.replace("www.", "").slice(0, -1))?.url, lien);
});

test("Une redirection suivie d’un refus conserve le portail et le lien final", async t => {
  const { default: https } = await import("node:https");
  const { Readable } = await import("node:stream");
  const { EventEmitter } = await import("node:events");
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, OPENAI_API_KEY: "", ANNONCE_FETCH_URL: "" };
  const court = "https://partage.example/fiche";
  const final = "https://www.seloger.com/annonces/achat/appartement/nantes-44/123456789.htm";
  t.mock.method(https, "get", (url: URL, options: unknown, recevoir: (res: unknown) => void) => {
    recevoir(Object.assign(Readable.from([]), url.href === court
      ? { statusCode: 302, headers: { location: final } } : { statusCode: 403, headers: {} }));
    return new EventEmitter();
  });
  const rep = await POST(new NextRequest("https://www.toutlmnp.fr/api/annonce", {
    method: "POST", body: JSON.stringify({ url: court }),
  }));
  const r = await rep.json();
  assert.equal(r.portail, "SeLoger");
  assert.equal(r.partielle.url, final);
  assert.equal(r.recherche, "configuration");
});

test("Une fiche partagée n’importe ni URL, ni loyer, ni profil personnel", async () => {
  async function lire(fiche: string) {
    return (await POST(new NextRequest("https://www.toutlmnp.fr/api/annonce", {
      method: "POST", body: JSON.stringify({ fiche }),
    }))).json();
  }
  const bien = "#bien=ap&prix=487234&surface=38.2&pieces=2&ville=Paris&cp=75013&neuf=1";
  const rep = await lire(bien + "&loyer=5000&apport=1200&url=https://example.com");
  assert.equal(rep.via, "partage");
  assert.equal(rep.annonce.url, "");
  assert.equal(rep.annonce.villeKey, "paris-13");
  assert.equal(rep.champs.apport, undefined);
  assert.notEqual(rep.champs.loyer, "5000");
  assert.equal(rep.champs.notaire, "12181");
  assert.equal((await lire(bien.replace("38.2", "NaN"))).ok, false);
  assert.equal((await lire(bien.replace("Paris", "https://example.com"))).ok, false);
});
