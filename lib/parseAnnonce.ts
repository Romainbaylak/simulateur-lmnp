// Lecture d'une annonce immobilière à partir du HTML de sa page.
//
// Les portails exposent presque tous les mêmes formats structurés : JSON-LD
// (schema.org), balises OpenGraph, et pour les applications React/Vue un bloc
// d'état initial (__NEXT_DATA__, __NUXT__). On les lit dans cet ordre, puis on
// complète par des motifs de texte. Chaque étape ne remplit que les champs
// encore vides : aucune n'écrase une donnée déjà trouvée.

import { allVillesList, loyersData } from "@/data/loyers";
import type { AnnonceExtraite } from "./estimations";

export const PORTAILS: { hote: RegExp; nom: string }[] = [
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

export function urlValide(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname.includes(".");
  } catch { return false; }
}

/* ── Utilitaires ─────────────────────────────────────────────────────────── */

const sansAccent = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Lit un nombre français : « 250 000 », « 250.000 », « 65,5 ». */
function nombre(brut: string | number | null | undefined): number | null {
  if (brut == null) return null;
  if (typeof brut === "number") return Number.isFinite(brut) ? brut : null;
  const net = brut
    .replace(/[\u00a0\u202f\s]/g, "")
    .replace(/[^\d.,-]/g, "")
    .replace(/\.(?=\d{3}\b)/g, "")
    .replace(",", ".");
  const n = parseFloat(net);
  return Number.isFinite(n) ? n : null;
}

/** Décode les entités HTML les plus courantes. */
function deHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;|&#38;/gi, "&")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&eacute;/gi, "é").replace(/&egrave;/gi, "è").replace(/&agrave;/gi, "à")
    .replace(/&ccedil;/gi, "ç").replace(/&ocirc;/gi, "ô").replace(/&ecirc;/gi, "ê")
    .replace(/\s+/g, " ")
    .trim();
}

/* ── Villes ──────────────────────────────────────────────────────────────── */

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
  const plat = sansAccent(texte);

  // Arrondissement explicite : « Paris 11e », « Lyon 3ème ». On parcourt
  // toutes les occurrences : une adresse contient souvent le département
  // (« paris-75 ») avant l'arrondissement réel (« paris-11eme »).
  for (const arr of Array.from(plat.matchAll(/\b(paris|lyon|marseille)[\s-]*(\d{1,2})\s*(?:er|e|eme|ieme)?\b/g))) {
    const key = `${arr[1]}-${parseInt(arr[2], 10)}`;
    if (loyersData[key]) return { key, label: loyersData[key].label };
  }

  const cp = texte.match(/\b(\d{5})\b/);
  if (cp) {
    const parCp = villeParCodePostal(cp[1]);
    if (parCp && loyersData[parCp.key]) return parCp;
  }

  for (const v of VILLES_TRI) {
    const l = sansAccent(v.label);
    if (l.length < 4) continue;
    if (new RegExp(`(^|[^a-z0-9])${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(plat)) {
      return { key: v.key, label: v.label };
    }
  }
  return null;
}

/* ── Étape 1 : JSON-LD ───────────────────────────────────────────────────── */

type Brut = Record<string, unknown>;

function aplatirJsonLd(noeud: unknown, out: Brut[]): void {
  if (!noeud) return;
  if (Array.isArray(noeud)) { noeud.forEach(n => aplatirJsonLd(n, out)); return; }
  if (typeof noeud !== "object") return;
  const o = noeud as Brut;
  out.push(o);
  if (o["@graph"]) aplatirJsonLd(o["@graph"], out);
  if (o.mainEntity) aplatirJsonLd(o.mainEntity, out);
  if (o.itemListElement) aplatirJsonLd(o.itemListElement, out);
  if (o.item) aplatirJsonLd(o.item, out);
}

function lireJsonLd(html: string, a: AnnonceExtraite): void {
  const blocs = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  const noeuds: Brut[] = [];
  for (const bloc of blocs) {
    const corps = bloc.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    try { aplatirJsonLd(JSON.parse(corps), noeuds); } catch { /* bloc illisible, on continue */ }
  }
  for (const n of noeuds) {
    const offres = (Array.isArray(n.offers) ? n.offers[0] : n.offers) as Brut | undefined;
    if (a.prix == null) {
      const p = nombre((offres?.price ?? n.price ?? offres?.lowPrice) as string | number | undefined);
      if (p && p > 1000) a.prix = p;
    }
    if (a.surface == null) {
      const fs = n.floorSize as Brut | undefined;
      const s = nombre((fs?.value ?? n.floorSize ?? n.area) as string | number | undefined);
      if (s && s > 5 && s < 2000) a.surface = s;
    }
    if (a.pieces == null) {
      const p = nombre((n.numberOfRooms ?? n.numberOfRoomsTotal) as string | number | undefined);
      if (p && p > 0 && p < 30) a.pieces = p;
    }
    if (!a.titre && typeof n.name === "string") a.titre = deHtml(n.name);
    if (!a.description && typeof n.description === "string") a.description = deHtml(n.description).slice(0, 600);
    const adr = n.address as Brut | undefined;
    if (adr) {
      if (!a.villeLabel && typeof adr.addressLocality === "string") {
        const v = trouverVille(String(adr.addressLocality) + " " + String(adr.postalCode ?? ""));
        if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
        else a.villeLabel = deHtml(String(adr.addressLocality));
      }
      if (!a.codePostal && adr.postalCode) a.codePostal = String(adr.postalCode);
    }
  }
}

/* ── Étape 2 : OpenGraph et balises meta ─────────────────────────────────── */

function meta(html: string, cle: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${cle}["'][^>]*>`, "i");
  const balise = html.match(re)?.[0];
  if (!balise) return null;
  const val = balise.match(/content=["']([^"']*)["']/i)?.[1];
  return val ? deHtml(val) : null;
}

function lireMeta(html: string, a: AnnonceExtraite): void {
  const titre = meta(html, "og:title") ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (titre && !a.titre) a.titre = deHtml(titre);
  const desc = meta(html, "og:description") ?? meta(html, "description");
  if (desc && !a.description) a.description = desc.slice(0, 600);
  if (a.prix == null) {
    const p = nombre(meta(html, "og:price:amount") ?? meta(html, "product:price:amount"));
    if (p && p > 1000) a.prix = p;
  }
}

/* ── Étape 3 : état initial des applications JavaScript ──────────────────── */

/** Cherche une clé numérique dans un JSON brut, sans le parser entièrement. */
function cleNumerique(json: string, cles: string[], min: number, max: number): number | null {
  for (const cle of cles) {
    const re = new RegExp(`"${cle}"\\s*:\\s*"?([\\d.,]+)"?`, "i");
    const m = json.match(re);
    const n = nombre(m?.[1]);
    if (n != null && n >= min && n <= max) return n;
  }
  return null;
}

function lireEtatInitial(html: string, a: AnnonceExtraite): void {
  const blocs = [
    html.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1],
    html.match(/window\.__NUXT__\s*=\s*([\s\S]*?)<\/script>/i)?.[1],
    html.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)<\/script>/i)?.[1],
    html.match(/window\.__PRELOADED_STATE__\s*=\s*([\s\S]*?)<\/script>/i)?.[1],
  ].filter(Boolean) as string[];

  for (const json of blocs) {
    if (a.prix == null) a.prix = cleNumerique(json, ["price", "prix", "priceValue", "sellingPrice"], 5000, 50_000_000) ?? undefined;
    if (a.surface == null) a.surface = cleNumerique(json, ["surface", "surfaceArea", "livingArea", "square", "area"], 6, 2000) ?? undefined;
    if (a.pieces == null) a.pieces = cleNumerique(json, ["roomsQuantity", "rooms", "nbRooms", "pieces", "numberOfRooms"], 1, 30) ?? undefined;
    if (a.chargesCoproMensuelles == null) {
      a.chargesCoproMensuelles = cleNumerique(json, ["charges", "monthlyCharges", "coproCharges", "condominiumFees"], 10, 2000) ?? undefined;
    }
    if (a.taxeFonciere == null) {
      a.taxeFonciere = cleNumerique(json, ["propertyTax", "taxeFonciere", "landTax"], 50, 50000) ?? undefined;
    }
    if (!a.codePostal) {
      const cp = json.match(/"(?:postalCode|zipcode|zipCode|cp)"\s*:\s*"?(\d{5})"?/i)?.[1];
      if (cp) a.codePostal = cp;
    }
    if (!a.villeLabel) {
      const ville = json.match(/"(?:city|cityLabel|ville|locality)"\s*:\s*"([^"]{2,60})"/i)?.[1];
      if (ville) {
        const v = trouverVille(deHtml(ville) + " " + (a.codePostal ?? ""));
        if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
        else a.villeLabel = deHtml(ville);
      }
    }
  }
}

/* ── Étape 4 : motifs de texte ───────────────────────────────────────────── */

function lireTexte(html: string, a: AnnonceExtraite): void {
  // On ne garde que le corps visible, sans scripts ni styles
  const texte = deHtml(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
  );
  const base = `${a.titre ?? ""} ${a.description ?? ""} ${texte}`.slice(0, 40000);
  const plat = sansAccent(base);

  if (a.prix == null) {
    const m = base.match(/(\d[\d\s\u00a0\u202f.]{4,12})\s*€(?!\s*\/)/);
    const p = nombre(m?.[1]);
    if (p && p >= 10000 && p <= 50_000_000) a.prix = p;
  }
  if (a.surface == null) {
    const m = base.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*m(?:²|2|\u00b2)(?![a-z0-9])/i);
    const s = nombre(m?.[1]);
    if (s && s >= 6 && s <= 2000) a.surface = s;
  }
  if (a.pieces == null) {
    const m = plat.match(/(\d{1,2})\s*pi(?:e|è)ces?\b/) ?? plat.match(/\bt\s?(\d{1,2})\b/);
    const p = nombre(m?.[1]);
    if (p && p >= 1 && p <= 30) a.pieces = p;
  }
  if (a.chargesCoproMensuelles == null) {
    const m = base.match(/charges?[^.\n]{0,40}?(\d[\d\s\u00a0.]{1,8})\s*€\s*(?:\/|par\s+)?\s*mois/i);
    const c = nombre(m?.[1]);
    if (c && c >= 5 && c <= 3000) a.chargesCoproMensuelles = c;
  }
  if (a.taxeFonciere == null) {
    const m = base.match(/taxe\s+fonci[eè]re[^.\n]{0,40}?(\d[\d\s\u00a0.]{1,8})\s*€/i);
    const t = nombre(m?.[1]);
    if (t && t >= 50 && t <= 50000) a.taxeFonciere = t;
  }
  if (a.type == null) {
    if (/\bmaison|villa|longere|fermette|mas\b/.test(plat)) a.type = "ma";
    else if (/\bappartement|studio|duplex|loft|t\s?\d\b/.test(plat)) a.type = "ap";
  }
  if (a.meuble == null) a.meuble = /\bmeubl[eé]/.test(plat);
  if (a.dpe == null) {
    const m = base.match(/\bDPE\s*:?\s*([A-G])\b/i);
    if (m) a.dpe = m[1].toUpperCase();
  }
  if (!a.villeKey) {
    const source = `${a.titre ?? ""} ${a.villeLabel ?? ""} ${a.codePostal ?? ""} ${base.slice(0, 3000)}`;
    const v = trouverVille(source);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
  }
}

/* ── Étape 0 : l'adresse elle-même ───────────────────────────────────────
   Les portails décrivent le bien dans le chemin de l'URL :
   « /annonce/achat/ile-de-france/paris-75/paris-11eme/appartement-3-pieces-62m2 ».
   C'est peu, mais c'est lisible même quand la page est inaccessible. */

export function lireAdresse(url: string, a: AnnonceExtraite): void {
  let chemin: string;
  try { chemin = decodeURIComponent(new URL(url).pathname + " " + new URL(url).search); }
  catch { return; }
  const plat = sansAccent(chemin).replace(/[/_+]/g, " ");

  if (a.type == null) {
    if (/\bmaison|villa|longere|fermette\b/.test(plat)) a.type = "ma";
    else if (/\bappartement|studio|duplex|loft\b/.test(plat)) a.type = "ap";
  }
  if (a.pieces == null) {
    const m = plat.match(/(\d{1,2})\s*-?\s*pieces?\b/) ?? plat.match(/\bt-?(\d{1,2})\b/);
    const p = nombre(m?.[1]);
    if (p && p >= 1 && p <= 30) a.pieces = p;
  }
  if (a.surface == null) {
    const m = plat.match(/(\d{2,4})\s*-?\s*m2\b/);
    const sf = nombre(m?.[1]);
    if (sf && sf >= 6 && sf <= 2000) a.surface = sf;
  }
  if (a.prix == null) {
    const m = plat.match(/(\d{5,8})\s*-?\s*(?:euros?|eur)\b/);
    const pr = nombre(m?.[1]);
    if (pr && pr >= 10000 && pr <= 50_000_000) a.prix = pr;
  }
  if (!a.villeKey) {
    const v = trouverVille(chemin.replace(/[/_-]/g, " "));
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
  }
  if (!a.codePostal) {
    const m = plat.match(/\b(\d{5})\b/);
    if (m) a.codePostal = m[1];
  }
}

/* ── Point d'entrée ──────────────────────────────────────────────────────── */

export function parseAnnonce(html: string, url: string): AnnonceExtraite {
  const a: AnnonceExtraite = { url, source: portailDe(url) ?? "Annonce" };
  lireJsonLd(html, a);
  lireMeta(html, a);
  lireEtatInitial(html, a);
  lireTexte(html, a);
  lireAdresse(url, a);

  // Le code postal reste la source la plus fiable pour la commune
  if (a.codePostal && !a.villeKey) {
    const v = trouverVille(a.codePostal);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
  }
  if (!a.type) a.type = "ap";
  return a;
}

/** Lecture d'une annonce copiée-collée par le client : seul le texte compte. */
export function parseContenuColle(contenu: string, url: string): AnnonceExtraite {
  const a: AnnonceExtraite = { url, source: portailDe(url) ?? "Annonce" };
  // Un copier-coller depuis le navigateur peut contenir du HTML comme du texte
  lireJsonLd(contenu, a);
  lireEtatInitial(contenu, a);
  lireTexte(contenu, a);
  lireAdresse(url, a);
  if (a.codePostal && !a.villeKey) {
    const v = trouverVille(a.codePostal);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
  }
  if (!a.type) a.type = "ap";
  return a;
}

/** Une annonce n'est exploitable que si l'on tient au moins le prix. */
export function annonceExploitable(a: AnnonceExtraite): boolean {
  return !!(a.prix && a.prix > 1000);
}
