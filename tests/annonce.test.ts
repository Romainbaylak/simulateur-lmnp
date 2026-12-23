import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../app/api/annonce/route";
import { normaliserLien, parseAnnonce, annonceExploitable, lireAdresse } from "../lib/parseAnnonce";
import { adressePublique } from "../lib/telechargerAnnonce";
import { completerAnnonce, type AnnonceExtraite } from "../lib/estimations";

const jsonLd = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const lien = "https://www.seloger.com/annonce/achat/paris-75/paris-75000/ref";

test("SeLoger : le bien prime sur l'organisation, le menu et le prix au m²", () => {
  const a = parseAnnonce(
    jsonLd({ "@type": "Organization", name: "SeLoger", address: { addressLocality: "Paris 9e" } }) +
    jsonLd({
      "@type": "RealEstateListing", name: "Appartement à vendre T2/F2 32 m² 264000 € Paris (75018)",
      itemOffered: { "@type": "APARTMENT", numberOfRooms: "2", floorSize: { value: "32" } },
      offers: { price: "" }
    }) + "<nav>Maisons à vendre</nav><main>8 250 €/m² Charges de copropriété 1200 € 1 200 €/an</main>", lien);
  assert.deepEqual([a.type, a.prix, a.villeKey, a.codePostal, a.pieces, a.surface], ["ap", 264000, "paris-18", "75018", 2, 32]);
  assert.equal(completerAnnonce(a).champs.chargesCopro, "1200");
});

test("PAP : données Product, charges mensuelles et taxe annuelle", () => {
  const a = parseAnnonce(jsonLd({
    "@type": "Product", name: "Vente appartement 3&nbsp;pièces",
    offers: { price: "548000", priceCurrency: "EUR" },
    address: { addressLocality: "Paris", postalCode: "75012" },
    additionalProperty: [{ name: "Surface", value: "63.00" }, { name: "Nombre de pièces", value: 3 }],
  }) + "<div>Charges mensuelles 250€ Taxe foncière 1317€</div>", "https://www.pap.fr/annonces/bien");
  const { champs, estimations } = completerAnnonce(a);
  assert.deepEqual([a.source, a.surface, a.prix, a.villeKey, champs.chargesCopro, champs.taxeFonciere],
    ["PAP", 63, 548000, "paris-12", "3000", "1317"]);
  assert.ok(estimations.some(e => e.champ === "loyer"));
  assert.ok(!estimations.some(e => e.champ === "chargesCopro" || e.champ === "taxeFonciere"));
});

test("Orpi : surface décimale, honoraires inclus et charges annuelles", () => {
  const a = parseAnnonce(`<title>Appartement Paris 18 (75018) 17,51 m² T1 à vendre, 120 000 € | Orpi</title>
    <body><nav>Maison</nav>110 000 € hors honoraires. Charges annuelles : 588 €</body>`, "https://www.orpi.com/annonce");
  assert.deepEqual([a.type, a.prix, a.surface, a.pieces, a.chargesCoproMensuelles], ["ap", 120000, 17.51, 1, 49]);
});

test("Leboncoin : état Next.js, prix en tableau et attributs de l'annonce", () => {
  const ad = { price: [160000], subject: "T2 à Nantes", location: { city: "Nantes", zipcode: "44000" },
    attributes: [{ key: "square", value: "41" }, { key: "rooms", value: "2" }] };
  const page = { props: { pageProps: { similarAds: [{ price: [99999], subject: "Autre bien" }], ad } } };
  const a = parseAnnonce(`<script id="__NEXT_DATA__">${JSON.stringify(page)}</script>`, "https://www.leboncoin.fr/ad/ventes_immobilieres/123");
  assert.deepEqual([a.prix, a.surface, a.pieces, a.villeKey], [160000, 41, 2, "nantes"]);
});

test("Agence : références dans un graphe JSON-LD, objets et montants imbriqués", () => {
  const a = parseAnnonce(jsonLd({ "@graph": [
    { "@type": "RealEstateListing", offers: { "@id": "#offre" }, mainEntity: { "@id": "#bien" } },
    { "@type": "Offer", "@id": "#offre", priceSpecification: { price: "380000.00" } },
    { "@type": "House", "@id": "#bien", floorSize: { value: "122,5" }, numberOfRooms: { value: 5 } },
  ] }), "https://agence.fr/vente");
  assert.deepEqual([a.prix, a.surface, a.pieces, a.type], [380000, 122.5, 5, "ma"]);
});

test("Métadonnées, caractères HTML et balises microdata", () => {
  const a = parseAnnonce(`<meta content="L'appartement &agrave; Lille" property="og:title">
    <meta itemprop="price" content="250.000"><div>3 pièces 57 m<sup>2</sup></div>`, "");
  assert.deepEqual([a.villeKey, a.prix, a.surface], ["lille", 250000, 57]);
});

test("Texte court, loyer HC et périodicités", () => {
  const a = parseAnnonce("T2 Nantes 42 m² 189 000 € charges 240 €/trimestre loué 820 € HC/mois", "");
  assert.equal(a.prix, 189000);
  assert.equal(completerAnnonce(a).champs.chargesCopro, "960");
  assert.equal(a.loyerMensuel, 820);
  assert.equal(parseAnnonce("Studio 128 000 € loué 760 € charges comprises", "").loyerMensuel, undefined);
});

test("Aucune simulation à partir d'une liste, d'un loyer ou de prix annexes", () => {
  for (const html of [
    "<title>123 annonces achat à Paris</title>Studio 120 000 €",
    "<h1>Appartement à louer</h1>12 000 €",
    "T2 Paris 12 000 €/m² ou 5 000 €/mois",
    "<title>Annonce expirée</title>Appartement 90 000 €",
    "Appartement 43 m² Travaux : 35 000 € Annonces similaires 280 000 €",
    "<title>Just a moment...</title>",
  ]) assert.equal(annonceExploitable(parseAnnonce(html, lien)), false, html);
});

test("Lien de partage et données partielles sans accès réseau", () => {
  const url = normaliserLien("Regarde cette annonce https://www.pap.fr/annonces/appartement-lyon-3e-44m2-r123#contact")!.href;
  const a: AnnonceExtraite = { url, source: "PAP" };
  lireAdresse(url, a);
  assert.deepEqual([a.villeKey, a.surface, a.type], ["lyon-3", 44, "ap"]);
  assert.equal(normaliserLien("www.pap.fr/annonces/123")?.protocol, "https:");
});

test("Refus des adresses internes, des identifiants et des protocoles non web", () => {
  for (const url of ["https://localhost", "http://127.0.0.1", "http://[::1]", "http://0x7f000001",
    "https://nom:mdp@site.fr", "file:///etc/hosts", "http://site.fr:8080", "ftp://site.fr"])
    assert.equal(normaliserLien(url), null);
  for (const ip of ["10.0.0.1", "169.254.169.254", "192.168.10.1", "::ffff:127.0.0.1", "fd00::1"])
    assert.equal(adressePublique(ip), false);
  assert.equal(adressePublique("1.1.1.1"), true);
});

test("API : texte seul, sans clé ni seuil de 120 caractères", async () => {
  const req = new NextRequest("https://www.toutlmnp.fr/api/annonce", { method: "POST",
    body: JSON.stringify({ contenu: "Studio à Nantes 22 m² 110 000 €" }) });
  const data = await (await POST(req)).json();
  assert.equal(data.via, "colle");
  assert.equal(data.annonce.prix, 110000);
  assert.ok(Number(data.champs.loyer) > 0);
});

test("Privilégier les charges annuelles explicites et garder les décimales", () => {
  const a = parseAnnonce("<title>T2 de 56,54 m² Nantes</title>139 990 € Charges mensuelles 116,66 €. Charges courantes par an : 1428,0 € Surface habitable : 56,5 m²", "");
  assert.equal(completerAnnonce(a).champs.chargesCopro, "1428");
  assert.equal(a.surface, 56.54);
  assert.equal(parseAnnonce("Charges de copropriété 61.08 € par mois", "").chargesCoproMensuelles, 61.08);
});

test("Une page de résultats dont le titre est au singulier ne suffit pas", () => {
  const a = parseAnnonce("<h1>Appartement à vendre Nantes</h1><main>112 annonces immobilières <p>T2 35 m² 168 000 €</p></main>", "");
  assert.equal(annonceExploitable(a), false);
});

const bellesDemeures = "https://www.bellesdemeures.com/annonces/vente/tt-2-tb-1-pl-48254/288060191/?geoId=AD08FR31096&postalCode=75015";

test("Belles Demeures, le paramètre postalCode complète Paris 15e sans reprendre pl-48254", async () => {
  const contenu = "Appartement à vendre à Paris 15ème | 1 248 000 € | 5 Pièces | 106,06 m². Charges : 275€/mois.";
  const a = parseAnnonce(`<title>${contenu}</title>`, bellesDemeures);
  assert.deepEqual([a.codePostal, a.villeKey, a.prix, a.surface, a.pieces], ["75015", "paris-15", 1248000, 106.06, 5]);
  const req = new NextRequest("https://www.toutlmnp.fr/api/annonce", { method: "POST",
    body: JSON.stringify({ url: bellesDemeures, contenu }) });
  const data = await (await POST(req)).json();
  assert.equal(data.annonce.codePostal, "75015");
  assert.equal(data.champs.chargesCopro, "3300");
  assert.equal(data.champs.loyer, "2860");
});

test("Sur tous les portails, ni les références ni les paramètres de suivi ne localisent le bien", () => {
  for (const domaine of ["seloger.com", "pap.fr", "bellesdemeures.com", "agence.example"]) {
    for (const id of ["pl-48254", "ref_75018", "69002", "id/13001", "lot%2D75009", "75012.htm"]) {
      const url = `https://www.${domaine}/vente/${id}/288060191/?geoId=75011&tracking=13002#75015`;
      const a: AnnonceExtraite = { url, source: domaine };
      lireAdresse(url, a);
      assert.equal(a.codePostal, undefined, url);
      assert.equal(a.villeKey, undefined, url);
      assert.equal(a.villeLabel, undefined, url);
    }
  }
});

test("Les codes postaux nommés sont utilisables, les paramètres ambigus sont ignorés", () => {
  for (const fin of ["?code_postal=69003", "?postalCode=69003", "?zipCode=69003", "?CP=69003", "/code-postal-69003"]) {
    const a = parseAnnonce("T3 52 m² 220 000 €", "https://agence.example/id-75012" + fin);
    assert.deepEqual([a.codePostal, a.villeKey], ["69003", "lyon-3"], fin);
  }
  for (const fin of ["?cp=75015&postalCode=69003", "?cp=75015-75016", "?cp=123456", "?cp=75015&cp=69003"]) {
    const a = parseAnnonce("T3 52 m² 220 000 €", "https://agence.example/48254" + fin);
    assert.equal(a.codePostal, undefined, fin);
    assert.equal(a.villeKey, undefined, fin);
  }
});

test("Le texte et les champs structurés priment sur les filtres de l’URL", () => {
  const lien = "https://agence.example/annonce/ref-69002?postalCode=75015";
  const struct = jsonLd({ "@type": "Apartment", address: { addressLocality: "Nantes", postalCode: "44000" } });
  for (const contenu of [struct, "Référence 75012. Nantes (44000) 45 m² 150 000 €",
      "Appartement à Nantes 44000 45 m² 150 000 € " + lien]) {
    const a = parseAnnonce(contenu, lien);
    assert.deepEqual([a.villeKey, a.codePostal], ["nantes", "44000"]);
  }
  const autre = parseAnnonce("Réf. 69002 Appartement à Paris 18e 45 m² 270 000 €", lien);
  assert.equal(autre.villeKey, "paris-18");
  assert.equal(autre.codePostal, undefined);
});
