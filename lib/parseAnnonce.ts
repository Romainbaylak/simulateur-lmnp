// Lecture d'une annonce immobilière à partir du HTML de sa page.
//
// Les portails exposent presque tous les mêmes formats structurés : JSON-LD
// (schema.org), balises OpenGraph, et pour les applications React/Vue un bloc
// d'état initial (__NEXT_DATA__, __NUXT__). On les lit dans cet ordre, puis on
// complète par des motifs de texte. Chaque étape ne remplit que les champs
// encore vides : aucune n'écrase une donnée déjà trouvée.

import { load, type CheerioAPI } from "cheerio/slim";
import { allVillesList, loyersData } from "@/data/loyers";
import type { AnnonceExtraite } from "./estimations";

export const PORTAILS: { hote: RegExp; nom: string }[] = [
  { hote: /(^|\.)selogerneuf\.com$/i, nom: "SeLoger Neuf" },
  { hote: /(^|\.)seloger\.com$/i, nom: "SeLoger" },
  { hote: /(^|\.)leboncoin\.fr$/i, nom: "Leboncoin" },
  { hote: /(^|\.)bienici\.com$/i, nom: "Bien'ici" },
  { hote: /(^|\.)jinka\.fr$/i, nom: "Jinka" },
  { hote: /(^|\.)gensdeconfiance\.com$/i, nom: "Gens de Confiance" },
  { hote: /(^|\.)pap\.fr$/i, nom: "PAP" },
  { hote: /(^|\.)logic-immo\.com$/i, nom: "Logic-Immo" },
  { hote: /(^|\.)figaro(immo|immoneuf)?\.fr$/i, nom: "Figaro Immobilier" },
  { hote: /(^|\.)century21\.fr$/i, nom: "Century 21" },
  { hote: /(^|\.)orpi\.com$/i, nom: "Orpi" },
  { hote: /(^|\.)laforet\.com$/i, nom: "Laforêt" },
  { hote: /(^|\.)guy-hoquet\.com$/i, nom: "Guy Hoquet" },
  { hote: /(^|\.)iadfrance\.fr$/i, nom: "iad France" },
  { hote: /(^|\.)safti\.fr$/i, nom: "Safti" },
  { hote: /(^|\.)superimmo\.com$/i, nom: "SuperImmo" },
  { hote: /(^|\.)avendrealouer\.fr$/i, nom: "A Vendre A Louer" },
  { hote: /(^|\.)immobilier\.notaires\.fr$/i, nom: "Notaires de France" },
  { hote: /(^|\.)paruvendu\.fr$/i, nom: "ParuVendu" },
  { hote: /(^|\.)ouestfrance-immo\.com$/i, nom: "Ouest-France Immo" },
  { hote: /(^|\.)bellesdemeures\.com$/i, nom: "Belles Demeures" },
  { hote: /(^|\.)lefigaro\.fr$/i, nom: "Le Figaro Immobilier" },
  { hote: /(^|\.)green-acres\.fr$/i, nom: "Green-Acres" },
  { hote: /(^|\.)immoscout24\.fr$/i, nom: "ImmoScout24" },
];

/** Nom du portail si l'hôte est reconnu, sinon null. */
export function portailDe(url: string): string | null {
  try {
    const h = new URL(url).hostname.replace(/^www\./i, "");
    return PORTAILS.find(p => p.hote.test(h))?.nom ?? null;
  } catch { return null; }
}

/** Accepte aussi les liens sans protocole et les messages de partage mobiles. */
export function normaliserLien(saisie: string): URL | null {
  const texte = saisie.trim();
  if (!texte || texte.length > 4096) return null;
  const partage = texte.match(/(?:^|\s)(https?:\/\/[^\s<>"]+)/i)?.[1];
  const lien = partage ? partage.replace(/[.,;!?]+$/, "") : texte;
  try {
    const u = new URL(/^[a-z][\w+.-]*:/i.test(lien) ? lien : "https://" + lien);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port ||
        !u.hostname.includes(".") || /(?:^|\.)(?:internal|localhost|local|test|invalid)\.?$|^[0-9.]+$/i.test(u.hostname)) return null;
    u.hash = "";
    return u;
  } catch { return null; }
}

/* ── Utilitaires ─────────────────────────────────────────────────────────── */

const sansAccent = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Lit un nombre français : « 250 000 », « 250.000 », « 65,5 ». */
function nombre(brut: unknown): number | null {
  if (brut == null) return null;
  if (typeof brut === "number") return Number.isFinite(brut) ? brut : null;
  if (typeof brut !== "string") return null;
  const net = brut
    .replace(/[\u00a0\u202f\s]/g, "")
    .replace(/(?:€|euros?|eur|m²|m2)$/i, "")
    .replace(/\.(?=\d{3}\b)/g, "")
    .replace(",", ".");
  const n = Number(net);
  return Number.isFinite(n) ? n : null;
}

const VILLES_TRI = [...allVillesList].sort((a, b) => b.label.length - a.label.length);

/** Arrondissements déduits du code postal pour les trois grandes villes. */
function villeParCodePostal(cp: string): { key: string; label: string } | null {
  const n = parseInt(cp, 10);
  if (n >= 75001 && n <= 75020) {
    const a = n - 75000;
    return { key: `paris-${a}`, label: a === 1 ? "Paris 1er" : `Paris ${a}e` };
  }
  if (n >= 69001 && n <= 69009) {
    const a = n - 69000;
    return { key: `lyon-${a}`, label: a === 1 ? "Lyon 1er" : `Lyon ${a}e` };
  }
  if (n >= 13001 && n <= 13016) {
    const a = n - 13000;
    return { key: `marseille-${a}`, label: a === 1 ? "Marseille 1er" : `Marseille ${a}e` };
  }
  return null;
}

/** Reconnaît une commune dans un texte libre (nom ou code postal). */
export function trouverVille(texte: string): { key: string; label: string } | null {
  if (!texte) return null;
  const plat = sansAccent(texte).replace(/[-_]/g, " ");

  // Arrondissement explicite : « Paris 11e », « Lyon 3ème ». On parcourt
  // toutes les occurrences : une adresse contient souvent le département
  // (« paris-75 ») avant l'arrondissement réel (« paris-11eme »).
  for (const arr of Array.from(plat.matchAll(/\b(paris|lyon|marseille)[\s-]*(\d{1,2})\s*(?:er|e|eme|ieme)?\b/g))) {
    const key = `${arr[1]}-${parseInt(arr[2], 10)}`;
    if (loyersData[key]) return { key, label: loyersData[key].label };
  }

  const cp = texte.match(/\b((?:75|69|13)0\d{2})\b(?!\s*€)/);
  if (cp) {
    const parCp = villeParCodePostal(cp[1]);
    if (parCp && loyersData[parCp.key]) return parCp;
  }

  for (const v of VILLES_TRI) {
    const l = sansAccent(v.label).replace(/-/g, " ");
    if (l.length < 3) continue;
    if (new RegExp(`(^|[^a-z0-9])${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(plat)) {
      return { key: v.key, label: v.label };
    }
  }
  return null;
}

type Objet = Record<string, unknown>;
const objet = (v: unknown): Objet => v && typeof v === "object" && !Array.isArray(v) ? v as Objet : {};
const liste = (v: unknown): unknown[] => Array.isArray(v) ? v : v == null ? [] : [v];
const chaine = (v: unknown) => typeof v === "string" ? v.trim() : "";
const propre = (v: unknown) => load(chaine(v).slice(0, 10000)).text().replace(/\s+/g, " ").trim();

function mesure(v: unknown, min: number, max: number) {
  const valeur = liste(v)[0];
  const n = nombre(objet(valeur).value ?? objet(valeur).amount ?? valeur);
  return n != null && n >= min && n <= max ? n : undefined;
}

function localiser(a: AnnonceExtraite, ville: unknown, cp: unknown) {
  if (!a.codePostal && /^\d{5}$/.test(String(cp))) a.codePostal = String(cp);
  const nom = chaine(ville).slice(0, 80);
  const v = trouverVille(a.codePostal ?? "") ?? trouverVille(nom);
  if (v && !a.villeKey) { a.villeKey = v.key; a.villeLabel = v.label; }
  else if (nom && !a.villeLabel) a.villeLabel = nom;
}

function typeBien(texte: string) {
  const mot = sansAccent(texte).match(/\b(maison|villa|longere|fermette|house|singlefamilyresidence|appartement|apartment|studio|duplex|loft|[tf]\s?\d)\b/)?.[1];
  if (mot) return /^(maison|villa|longere|fermette|house|singlefamilyresidence)$/.test(mot) ? "ma" : "ap";
}

// Ne jamais emprunter l'adresse de l'agence, du site ou d'une annonce voisine.
function lireSchema($: CheerioAPI, a: AnnonceExtraite) {
  const noeuds: Objet[] = [];
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      for (const racine of liste(JSON.parse($(script).text()))) {
        noeuds.push(objet(racine), ...liste(objet(racine)["@graph"]).map(objet));
      }
    } catch { /* Certains portails livrent plusieurs blocs, dont un mal formé. */ }
  }
  const parId = new Map(noeuds.filter(n => n["@id"]).map(n => [n["@id"], n]));
  const resoudre = (v: unknown) => {
    const o = objet(liste(v)[0]);
    return parId.get(o["@id"]) ?? o;
  };
  const est = (n: Objet, re: RegExp) => liste(n["@type"]).some(t => re.test(chaine(t)));
  const bien = (n: Objet) => est(n, /^(RealEstateListing|Apartment|House|SingleFamilyResidence|Residence|Accommodation|Product|Offer)$/i);
  const principale = noeuds.find(n => est(n, /^RealEstateListing$/i))
    ?? noeuds.map(n => resoudre(n.mainEntity)).find(bien)
    ?? noeuds.find(bien)
    ?? noeuds.find(n => !n["@type"] && (n.offers || n.floorSize));
  if (!principale) return;
  const offre = resoudre(principale.offers);
  const specification = resoudre(offre.priceSpecification ?? principale.priceSpecification);
  const propriete = resoudre(principale.itemOffered ?? offre.itemOffered ?? principale.mainEntity ?? principale.about);
  for (const n of [principale, propriete]) {
    const champs: Objet = {};
    for (const p of liste(n.additionalProperty).map(objet)) {
      champs[sansAccent(chaine(p.name))] = p.value;
    }
    const o = resoudre(n.offers);
    if (!o.priceCurrency || o.priceCurrency === "EUR") {
      a.prix ??= mesure(o.price ?? n.price ?? specification.price, 5000, 50_000_000);
    }
    a.surface ??= mesure(n.floorSize ?? n.livingArea ?? n.area ?? champs["surface habitable"] ?? champs.surface, 6, 2000);
    a.pieces ??= mesure(n.numberOfRooms ?? n.numberOfRoomsTotal ?? champs["nombre de pieces"], 1, 30);
    a.titre ||= propre(n.name).slice(0, 240) || undefined;
    a.description ||= propre(n.description).slice(0, 1500) || undefined;
    a.type ??= typeBien([n["@type"], champs["type de bien"], n.name].join(" "));
    const adr = resoudre(n.address);
    localiser(a, adr.addressLocality, adr.postalCode);
  }
}

function lireMeta($: CheerioAPI, a: AnnonceExtraite) {
  const meta = (cle: string) => {
    const tag = $(`meta[property="${cle}"],meta[name="${cle}"],[itemprop="${cle}"]`).first();
    return tag.attr("content")?.trim() || tag.text().trim();
  };
  a.titre ||= (meta("og:title") || $("title").first().text() || $("h1").first().text()).trim().slice(0, 240);
  a.description ||= (meta("og:description") || meta("description")).slice(0, 1500);
  a.prix ??= mesure(meta("product:price:amount") || meta("og:price:amount") || meta("price"), 5000, 50_000_000);
  a.surface ??= mesure(meta("floorSize"), 6, 2000);
  a.pieces ??= mesure(meta("numberOfRooms"), 1, 30);
  localiser(a, meta("addressLocality"), meta("postalCode"));
}

export function programmeNeuf(url: string) {
  const lien = normaliserLien(url);
  if (!lien || portailDe(lien.href) !== "SeLoger Neuf") return null;
  const chemin = lien.pathname.match(/^\/annonces\/neuf\/programme\/[^/]+\/(\d{6,14})\/?$/i);
  if (!chemin) return null;
  const ids = lien.searchParams.getAll("unitId");
  const lot = ids.length === 1 && /^\d{6,14}$/.test(ids[0]) ? ids[0] : null;
  return { id: chemin[1], lot };
}

// Le prix du programme et les surfaces affichées dans la liste ne décrivent
// pas forcément le logement choisi. Lire uniquement sa ligne dans le stock.
function lireLot($: CheerioAPI, cible: NonNullable<ReturnType<typeof programmeNeuf>>, a: AnnonceExtraite) {
  if (!cible.lot) return;
  let programme;
  try {
    programme = JSON.parse($("#__NEXT_DATA__").first().text())?.props?.initialReduxState?.detailsAnnonce?.annonce;
  } catch { return; }
  if (String(programme?.programId) !== cible.id) return;
  const lots = liste(programme.propertyTypes).map(objet).flatMap(g =>
    liste(g.propertiesByType).map(objet).filter(l => String(l.id) === cible.lot)
      .map(l => ({ l, typeId: g.propertyTypeId })));
  if (lots.length !== 1) return;
  const { l: lot, typeId } = lots[0];
  const prix = mesure(lot.price, 5000, 50_000_000);
  const surface = mesure(lot.livingArea, 6, 2000);
  if (!prix || !surface) return;
  a.prix = prix;
  a.surface = surface;
  a.pieces = mesure(lot.rooms, 1, 30);
  a.type = typeId === 1 ? "ap" : typeId === 2 ? "ma" : undefined;
  a.titre = chaine(programme.name).slice(0, 180);
  const ville = programme.location?.city;
  localiser(a, ville?.cityName, ville?.zipCode);
}

// État sérialisé par Next, Nuxt ou d'autres applications. Ne pas exécuter de JS.
// On retient un seul objet, sans combiner les prix d'une liste de résultats.
function lireEtatInitial($: CheerioAPI, a: AnnonceExtraite) {
  const candidats: Objet[] = [];
  const visiter = (val: unknown, profondeur = 0) => {
    if (profondeur > 12 || candidats.length > 50) return;
    if (Array.isArray(val)) {
      if (val.length === 1) visiter(val[0], profondeur + 1);
      return;
    }
    const n = objet(val);
    if (n.price || n.prix || n.sellingPrice || n.priceValue || n.listingPrice) candidats.push(n);
    for (const [k,v] of Object.entries(n)) {
      if (v && typeof v === "object" && !/similar|recommend|related|agency|suggest|finance|mortgage|advertis/i.test(k)) visiter(v, profondeur + 1);
    }
  };
  for (const script of $("script").toArray()) {
    const contenu = $(script).text().trim();
    const json = $(script).is('#__NEXT_DATA__, #__NUXT_DATA__, [type="application/json"]') ? contenu :
      contenu.match(/^(?:window\.)?__(?:INITIAL_STATE|PRELOADED_STATE|NUXT|APOLLO_STATE)__\s*=\s*([\s\S]*)/)?.[1];
    if (!json) continue;
    try {
      const etat = JSON.parse(json.replace(/;$/, ""));
      // Les traductions et widgets Leboncoin peuvent contenir des clés "price".
      const bien = a.source === "Leboncoin" && etat?.props?.pageProps?.ad;
      if (bien) candidats.unshift(objet(bien));
      else visiter(etat);
    } catch { /* État non JSON */ }
  }
  for (const n of candidats) {
    const attributs: Objet = {};
    for (const champ of liste(n.attributes).map(objet)) attributs[chaine(champ.key)] = champ.value ?? champ.value_label;
    const surface = mesure(n.livingArea ?? n.surface ?? n.surfaceArea ?? n.square ?? n.area ?? attributs.square, 6, 2000);
    const pieces = mesure(n.roomsQuantity ?? n.rooms ?? n.nbRooms ?? n.pieces ?? n.numberOfRooms ?? attributs.rooms, 1, 30);
    if (!surface && !pieces && !n.subject && !n.propertyType && !n.city && !n.location) continue;
    a.prix ??= mesure(n.price ?? n.prix ?? n.sellingPrice ?? n.priceValue ?? n.listingPrice, 5000, 50_000_000);
    a.surface ??= surface;
    a.pieces ??= pieces;
    a.titre ||= chaine(n.subject ?? n.title).slice(0, 240);
    a.description ||= propre(n.body ?? n.description).slice(0, 1500);
    a.type ??= typeBien(chaine(n.propertyType ?? n.realEstateType ?? n.subject));
    a.chargesCoproMensuelles ??= mesure(n.monthlyCharges ?? n.monthlyCondominiumFees, 1, 3000);
    a.taxeFonciere ??= mesure(n.taxeFonciere ?? n.propertyTax ?? n.landTax, 50, 50000);
    const adr = objet(n.location ?? n.address);
    localiser(a, n.city ?? n.cityLabel ?? n.ville ?? n.locality ?? adr.city ?? adr.addressLocality,
      n.postalCode ?? n.zipcode ?? n.zipCode ?? n.cp ?? adr.zipcode ?? adr.postalCode);
    return;
  }
}

// Les nombres consécutifs (code postal puis prix, étage puis surface…) ne
// forment pas forcément un seul montant. Ne joindre que les groupes de trois.
const MONTANT = String.raw`((?:\d{1,3}(?:[ .]\d{3}){1,2}|\d{1,8})(?:[,.]\d{1,2})?)\s*(?:€|euros?\b|eur\b)`;
function prixVente(texte: string) {
  for (const m of Array.from(texte.matchAll(new RegExp("\\b" + MONTANT, "gi")))) {
    const avant = texte.slice(Math.max(0, m.index! - 45), m.index);
    const apres = texte.slice(m.index! + m[0].length);
    if (/^\s*(?:\/|le m|du m|par (?:m|an|\/)|au m|hors honoraires|net vendeur)/i.test(apres) ||
        /(?:honoraires|travaux|taxe fonciere|loyer|charges|mensualite|revenus?|prix (?:au|par) m[²2])[^\d€]{0,20}$/.test(avant)) continue;
    const prix = mesure(m[1], 5000, 50_000_000);
    if (prix) return prix;
  }
}

function lireTexte(texte: string, a: AnnonceExtraite) {
  const plat = sansAccent(texte).replace(/\s+/g, " ").split(/(?:annonces|biens) similaires|vous aimerez aussi|autres biens a vendre/)[0];
  a.prix ??= prixVente(plat);
  const surfaceTitre = sansAccent(a.titre ?? "").match(/\b(\d{1,4}(?:[.,]\d+)?)\s*m\s*[²2]/);
  const surface = surfaceTitre ?? plat.match(/(?:surface (?:habitable|carrez)|superficie)\s*:?\s*(\d{1,4}(?:[.,]\d+)?)\s*m\s*[²2]/)
    ?? plat.match(/\b(\d{1,4}(?:[.,]\d+)?)\s*m\s*[²2](?![a-z0-9])/);
  a.surface ??= mesure(surface?.[1], 6, 2000);
  const pieces = plat.match(/\b(\d{1,2})\s*pieces?\b/) ?? plat.match(/\b[tf]\s?(\d{1,2})\b/);
  a.pieces ??= mesure(pieces?.[1], 1, 30) ?? (/\bstudios?\b/.test(plat) ? 1 : undefined);
  a.type ??= typeBien(plat);
  a.dpe ??= plat.match(/\bdpe\s*:?\s*([a-g])\b/)?.[1].toUpperCase();
  if (/\bmeublee?\b/.test(plat)) a.meuble = !/\bnon meublee?\b/.test(plat);

  const charges = new RegExp(String.raw`\bcharges?\b([^€\d]{0,55}?)` + MONTANT +
    String.raw`(?:\s*\d[\d .]*€)?\s*(?:(?:\/|par )\s*)?(?:(mois|an(?:nee)?|trimestre)\b)?`, "g");
  let chargeMensuelle: number | undefined;
  for (const m of Array.from(plat.matchAll(charges))) {
    if (/comprises|locatives|recuperables/.test(m[1])) continue;
    const periode = m[3] || m[1];
    const mois = /\ban(nuel|\b|nee)/.test(periode) ? 12 : /trimest/.test(periode) ? 3 : /mois|mensuel/.test(periode) ? 1 : 0;
    const montant = mesure(m[2], 1, 36000);
    if (mois && montant && montant / mois <= 3000) {
      // La simulation est annuelle. Une échéance affichée peut être arrondie.
      chargeMensuelle = montant / mois;
      if (mois === 12) break;
    }
  }
  a.chargesCoproMensuelles ??= chargeMensuelle;
  a.taxeFonciere ??= mesure(plat.match(new RegExp(String.raw`taxe fonciere[^€\d]{0,30}` + MONTANT))?.[1], 50, 50000);
  const loyer = plat.match(new RegExp(String.raw`\b(?:loyer|louee?)\b(?:mensuel|actuel|hors charges|hc|de|a|:|\s){0,30}` + MONTANT + String.raw`([^€]{0,32})`));
  if (loyer && !/^\s*(?:(?:\/|par )?mois\s*)?(?:cc\b|charges comprises|\/an|par an)/.test(loyer[2])) {
    a.loyerMensuel ??= mesure(loyer[1], 50, 10000);
  }

  // Une annonce copiée peut contenir son lien de partage ou une référence.
  // Les exclure aussi de la recherche d'arrondissement par code postal.
  const sansReferences = (s: string) => s
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " ")
    .replace(/\b(?:r[eé]f(?:[eé]rence)?|id|identifiant|mandat|pl|lot)\b[\s.:#/_-]*(?:n[°ºo]\s*)?\d+\b/gi, " ");
  const debut = sansReferences(texte.slice(0, 1000));
  const cp = debut.match(/\((\d{5})\)/)?.[1] ?? debut.match(/\b(\d{5})\b(?!\s*(?:€|euros?|eur\b))/i)?.[1];
  localiser(a, "", cp);
  if (!a.villeLabel) {
    const v = trouverVille(sansReferences(a.titre ?? "")) ?? trouverVille(debut);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
    else a.villeLabel = debut.match(/\b(Paris|Lyon)\b/i)?.[1];
  }
}

// Un nombre isolé dans une URL peut être une référence, même s’il correspond
// à un vrai code postal. Seuls les champs explicitement nommés font foi.
function codePostalDuLien(lien: URL, chemin: string): string | undefined {
  const codes = new Set<string>();
  lien.searchParams.forEach((valeur, cle) => {
    if (/^(?:cp|codepostal|postalcode|zip|zipcode)$/i.test(cle.replace(/[-_]/g, "")) && /^\d{5}$/.test(valeur)) {
      codes.add(valeur);
    }
  });
  const motif = /\b(?:cp|code\s*postal|postal\s*code|zip(?:\s*code)?)[\s:=]+(\d{5})\b/gi;
  for (const m of Array.from(chemin.matchAll(motif))) codes.add(m[1]);
  return codes.size === 1 ? Array.from(codes)[0] : undefined;
}

/** Informations présentes dans le lien, même si le serveur refuse la page. */
export function lireAdresse(url: string, a: AnnonceExtraite) {
  let lien: URL, chemin: string;
  try {
    lien = new URL(url);
    chemin = decodeURIComponent(lien.pathname).replace(/[/_+-]/g, " ");
  }
  catch { return; }
  const plat = sansAccent(chemin);
  a.type ??= typeBien(plat);
  a.pieces ??= mesure((plat.match(/\b(\d{1,2})\s*pieces?\b/) ?? plat.match(/\b[tf]\s?(\d{1,2})\b/))?.[1], 1, 30);
  a.surface ??= mesure(plat.match(/\b(\d{1,4}(?:[.,]\d+)?)\s*m[²2]/)?.[1], 6, 2000);
  a.prix ??= mesure(plat.match(/\b(\d{5,8})\s*(?:euros?|eur|€)/)?.[1], 5000, 50_000_000);
  // Ne pas laisser trouverVille réinterpréter un identifiant comme « 75012 ».
  const lieu = chemin.replace(/\b\d{5}\b/g, " ");
  if (!a.villeLabel && !a.villeKey) {
    const v = trouverVille(lieu);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
    else a.villeLabel = lieu.match(/\b(paris|lyon)\b/i)?.[1];
  }
  if (a.codePostal) return;
  const cp = codePostalDuLien(lien, chemin);
  if (!cp) return;
  // Les données de la fiche priment sur un filtre de recherche dans le lien.
  const arrondissement = villeParCodePostal(cp);
  if (a.villeLabel && arrondissement &&
      sansAccent(a.villeLabel) !== arrondissement.key.split("-")[0] &&
      a.villeKey !== arrondissement.key) return;
  if (a.villeKey && /^(paris|lyon|marseille)-\d+$/.test(a.villeKey) && arrondissement?.key !== a.villeKey) return;
  localiser(a, "", cp);
}

export function pageHorsAnnonce(titre: string) {
  return /\b(?:a louer|location (?:appartement|maison|studio)|\d+ (?:resultats|annonces|biens|appartements|maisons)|(?:appartements|maisons|biens) a vendre|resultats de recherche|toutes les annonces|annonce (?:supprimee|expiree|indisponible|retiree)|bien vendu|access denied|captcha|just a moment|verifiez que vous etes humain)\b/.test(sansAccent(titre).replace(/\s+/g, " "));
}

export function parseAnnonce(html: string, url: string): AnnonceExtraite {
  const a: AnnonceExtraite = { url, source: portailDe(url) ?? "Annonce" };
  const $ = load(html);
  if (!html.includes("<") && pageHorsAnnonce(html.slice(0, 120))) {
    return { ...a, titre: html.slice(0, 120) };
  }
  const titre = $("title").first().text().trim();
  const h1 = $("h1").first().text().trim();
  if (pageHorsAnnonce(titre + " " + h1)) return { ...a, titre: titre + " " + h1 };
  const programme = programmeNeuf(url);
  if (programme) {
    lireLot($, programme, a);
    return a;
  }
  // Parcourir le texte dans l’ordre du document, sans les menus, les scripts
  // ou les formulaires de financement. Ne pas modifier le DOM de la page.
  const contenu = $("main").first().get(0) ?? $("body").first().get(0) ?? $.root().get(0)!;
  const pile = contenu.children.slice().reverse();
  let visible = "";
  while (pile.length && visible.length < 80000) {
    const el = pile.pop()!;
    if (el.type === "text") visible += " " + el.data.trim();
    else if (el.type === "tag" && !/^(?:script|style|noscript|svg|template|nav|footer|form|iframe)$/.test(el.name)
      && !("hidden" in el.attribs)) {
      for (let i = el.children.length - 1; i >= 0; i--) pile.push(el.children[i]);
    }
  }
  if (/\b\d+\s+(?:annonces immobilières|résultats sur la carte)\b/i.test(visible.slice(0, 2000))) {
    return { ...a, titre: "Résultats de recherche" };
  }
  lireSchema($, a);
  lireMeta($, a);
  lireEtatInitial($, a);
  lireTexte([a.titre, titre, h1, a.description, visible].join(" "), a);
  lireAdresse(url, a);
  return a;
}

export function annonceExploitable(a: AnnonceExtraite): boolean {
  return !!(a.prix && a.prix >= 5000 && a.prix <= 50_000_000 &&
    (a.surface || a.type || a.pieces || a.villeLabel) && !pageHorsAnnonce(a.titre ?? ""));
}
