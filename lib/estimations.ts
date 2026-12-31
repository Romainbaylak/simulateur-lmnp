// Estimation des postes absents d'une annonce immobilière.
//
// Une annonce donne presque toujours le prix, la surface et la localisation,
// rarement la taxe foncière, les charges de copropriété ou le loyer de marché.
// Ces postes ont pourtant forcément un coût : on les estime ici, et chaque
// valeur estimée est signalée pour être affichée distinctement côté client.

import { tauxNotaire } from "./bienPartage";
import { loyersData } from "@/data/loyers";

export type ChampEstimable =
  | "prix" | "surface" | "loyer" | "notaire" | "chargesCopro" | "taxeFonciere"
  | "mobilier" | "travaux" | "assurancePNO" | "gestionLocativePct"
  | "entretienCourant" | "comptabilite";

export interface Estimation {
  champ: ChampEstimable;
  libelle: string;        // intitulé lisible du poste
  valeur: string;         // valeur injectée dans le formulaire
  affichage: string;      // valeur formatée pour le récapitulatif
  methode: string;        // d'où vient l'estimation
}

/** Données extraites d'une annonce (tout est optionnel : une annonce est incomplète par nature). */
export interface AnnonceExtraite {
  url: string;
  sourceWeb?: string;
  luLe?: number;
  neuf?: boolean;
  source: string;              // "SeLoger", "Leboncoin"…
  titre?: string;
  type?: "ap" | "ma";
  prix?: number;
  surface?: number;
  pieces?: number;
  villeKey?: string;
  villeLabel?: string;
  codePostal?: string;
  chargesCoproMensuelles?: number;
  taxeFonciere?: number;
  loyerMensuel?: number;
  meuble?: boolean;
  dpe?: string;
  description?: string;
}

/* ── Taxe foncière : ordre de grandeur en €/m² habitable et par an ──────────
   Les taux communaux varient fortement d'une ville à l'autre. Ces valeurs sont
   des ordres de grandeur destinés à ne pas laisser le poste à zéro ; elles sont
   toujours présentées comme estimées et à confirmer sur l'avis d'imposition. */
const TF_PAR_M2: Record<string, number> = {
  "paris": 11, "boulogne-billancourt": 13, "neuilly-sur-seine": 12, "versailles": 14,
  "courbevoie": 14, "levallois-perret": 13, "issy-les-moulineaux": 14, "montreuil": 20,
  "saint-denis": 22, "argenteuil": 22, "nanterre": 19, "creteil": 20, "vitry-sur-seine": 21,
  "lyon": 17, "villeurbanne": 17, "marseille": 20, "toulouse": 19, "nice": 17,
  "nantes": 20, "montpellier": 25, "strasbourg": 19, "bordeaux": 20, "lille": 22,
  "rennes": 19, "reims": 22, "saint-etienne": 22, "le-havre": 24, "toulon": 19,
  "grenoble": 22, "dijon": 21, "angers": 20, "nimes": 26, "clermont-ferrand": 20,
  "aix-en-provence": 17, "brest": 19, "le-mans": 23, "tours": 20, "amiens": 25,
  "limoges": 21, "annecy": 15, "perpignan": 24, "besancon": 21, "metz": 20,
  "orleans": 20, "rouen": 23, "mulhouse": 26, "caen": 21, "nancy": 23,
  "roubaix": 24, "tourcoing": 23, "avignon": 24, "poitiers": 21, "la-rochelle": 19,
  "bayonne": 19, "biarritz": 16, "cannes": 16, "antibes": 17, "pau": 21,
  "chambery": 19, "valence": 22, "troyes": 23, "lorient": 21, "quimper": 20,
  "saint-malo": 18, "vannes": 19, "colmar": 19, "laval": 21, "niort": 21,
  "la-roche-sur-yon": 20, "bourges": 22, "chartres": 21, "beauvais": 23,
  "calais": 24, "dunkerque": 23, "arras": 22, "compiegne": 21, "evreux": 23,
  "cherbourg-en-cotentin": 22, "saint-nazaire": 21, "ajaccio": 15, "bastia": 16,
};
const TF_M2_DEFAUT = 20;

// Repère de simulation, pas une reconstitution de la valeur locative cadastrale.
// BOFiP, BOI-IF-TFB-20-10-20-50, § 490-510 : eau, électricité, douche,
// lavabo, WC et raccordement à l’égout représentent 19 m² d’équivalences.
// https://bofip.impots.gouv.fr/bofip/2373-PGP.html/identifiant=BOI-IF-TFB-20-10-20-50-20121210
// On suppose ces équipements présents. La grille au m² les inclut déjà pour
// un logement de référence de 60 m². On ajuste uniquement en dessous de ce
// seuil, sans ajouter deux fois ces équipements ni minorer les grandes surfaces.
const EQUIPEMENTS = 4 + 2 + 4 + 3 + 3 + 3;
const SURFACE_REFERENCE = 60;

function calculTaxeFonciere(prix: number, surface: number, villeKey?: string) {
  if (!(surface > 0)) return {
    montant: prix > 0 ? Math.round(prix * 0.007 / 10) * 10 : 0,
    methode: "Surface inconnue. Estimation à 0,7 % du prix d’achat par an.",
  };

  const commune = villeKey?.replace(/-\d+$/, "") ?? "";
  const local = TF_PAR_M2[commune];
  const tarif = local ?? TF_M2_DEFAUT;
  const petiteSurface = surface < SURFACE_REFERENCE;
  const surfaceAjustee = petiteSurface
    ? SURFACE_REFERENCE * (surface + EQUIPEMENTS) / (SURFACE_REFERENCE + EQUIPEMENTS)
    : surface;
  const repere = local ? "Repère local" : "Repère par défaut";
  const montant = Math.round(surfaceAjustee * tarif / 10) * 10;
  const effectif = (montant / surface).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const ajustement = petiteSurface
    ? ` Sous ${SURFACE_REFERENCE} m², l’ajustement pour les équipements porte l’estimation à environ ${effectif} €/m².`
    : "";
  return {
    montant,
    methode: `${repere} de ${tarif} €/m² par an, pour ${surface.toLocaleString("fr-FR")} m².${ajustement} À confirmer sur l’avis de taxe foncière.`,
  };
}

export function estimerTaxeFonciere(prix: number, surface: number, villeKey?: string): number {
  return calculTaxeFonciere(prix, surface, villeKey).montant;
}

/** Charges de copropriété annuelles estimées, part propriétaire comprise. */
export function estimerChargesCopro(prix: number, surface: number, type: "ap" | "ma"): number {
  // Une maison n'a pas de copropriété : on retient un entretien courant réduit.
  if (type === "ma") return surface > 0 ? Math.round(surface * 8 / 10) * 10 : Math.round(prix * 0.003 / 10) * 10;
  if (surface > 0) return Math.round(surface * 32 / 10) * 10;   // ~32 €/m²/an, moyenne nationale
  return Math.round(prix * 0.01 / 10) * 10;
}

/** Repères mensuels du meublé, arrondis à la dizaine comme le loyer retenu. */
export function fourchetteLoyer(villeKey: string | undefined, type: "ap" | "ma", surface: number) {
  const grille = villeKey && loyersData[villeKey]?.[type];
  if (!grille || !Number.isFinite(surface) || surface <= 0) return null;
  const mensuel = (prixM2: number) => Math.round(prixM2 * surface / 10) * 10;
  return { bas: mensuel(grille.b), median: mensuel(grille.m), haut: mensuel(grille.h) };
}

export function estimerLoyer(villeKey: string | undefined, type: "ap" | "ma", surface: number): number | null {
  return fourchetteLoyer(villeKey, type, surface)?.median ?? null;
}

const fEuro = (v: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);

/**
 * Complète les données d'une annonce par des estimations, et renvoie la liste
 * des postes estimés pour pouvoir les signaler dans l'interface.
 */
export function completerAnnonce(a: AnnonceExtraite): {
  champs: Record<string, string>;
  estimations: Estimation[];
} {
  const champs: Record<string, string> = {};
  const estimations: Estimation[] = [];
  const type = a.type ?? "ap";
  const prix = a.prix ?? 0;
  const surface = a.surface ?? 0;

  const pousser = (champ: ChampEstimable, libelle: string, valeur: number | string, affichage: string, methode: string) => {
    champs[champ] = String(valeur);
    estimations.push({ champ, libelle, valeur: String(valeur), affichage, methode });
  };

  // ── Postes toujours absents d'une annonce ────────────────────────────────
  if (prix > 0) {
    const taux = tauxNotaire(a);
    const notaire = Math.round(prix * taux);
    pousser("notaire", "Frais de notaire", notaire, fEuro(notaire),
      taux === 0.025 ? "2,5 % du prix dans le neuf, à confirmer auprès du notaire." : "7,5 % du prix d'achat, barème de l'ancien.");
  }

  if (a.chargesCoproMensuelles != null && a.chargesCoproMensuelles > 0) {
    champs.chargesCopro = String(Math.round(a.chargesCoproMensuelles * 12));
  } else {
    const cc = estimerChargesCopro(prix, surface, type);
    if (cc > 0) pousser("chargesCopro", type === "ma" ? "Entretien annuel du bien" : "Charges de copropriété",
      cc, `${fEuro(cc)}/an`,
      surface > 0
        ? type === "ma" ? "Environ 8 €/m² par an pour une maison." : "Environ 32 €/m² par an, part propriétaire comprise."
        : type === "ma" ? "0,3 % du prix d’achat par an." : "1 % du prix d’achat par an.");
  }

  if (a.taxeFonciere != null && a.taxeFonciere > 0) {
    champs.taxeFonciere = String(Math.round(a.taxeFonciere));
  } else {
    const { montant, methode } = calculTaxeFonciere(prix, surface, a.villeKey);
    if (montant > 0) pousser("taxeFonciere", "Taxe foncière", montant, `${fEuro(montant)}/an`, methode);
  }

  // ── Loyer : seulement si l'annonce est une vente (pas de loyer affiché) ──
  if (a.loyerMensuel != null && a.loyerMensuel > 0) {
    champs.loyer = String(Math.round(a.loyerMensuel));
  } else {
    const l = estimerLoyer(a.villeKey, type, surface);
    if (l && l > 0) pousser("loyer", "Loyer mensuel hors charges", l, `${fEuro(l)}/mois`,
      `Loyer meublé médian à ${a.villeLabel ?? "cette commune"} (Observatoire des loyers), appliqué à ${surface.toLocaleString("fr-FR")} m².`);
  }

  // Les budgets mobilier et entretien sont laissés à la saisie de l’investisseur.
  pousser("assurancePNO", "Assurance PNO et loyers impayés", "3", "3 % des loyers",
    "Assurance propriétaire non occupant et garantie loyers impayés, en pourcentage des loyers hors charges.");
  pousser("comptabilite", "Comptabilité LMNP", "600", `${fEuro(600)}/an`,
    "Honoraires d'un cabinet pour une déclaration au réel.");

  return { champs, estimations };
}
