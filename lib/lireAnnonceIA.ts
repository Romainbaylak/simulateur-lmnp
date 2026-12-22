// Lecture d'une annonce par un modèle de langage.
//
// L'extraction par motifs (lib/parseAnnonce) reconnaît les formats structurés
// des grands portails. Elle échoue dès qu'une page sort de ces formats : site
// d'agence confidentiel, mise en page inhabituelle, contenu collé par le client
// où tout est mélangé. Un modèle lit ces cas-là sans qu'on ait rien à prévoir.
//
// Couche facultative : sans clé API, rien n'est appelé et l'extraction par
// motifs reste seule en place.

import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import type { AnnonceExtraite } from "./estimations";
import { trouverVille } from "./parseAnnonce";

export function lectureIADisponible(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

// Claude Opus 5.6 par défaut. Pour une extraction de ce type, Claude Haiku 5.5
// suffit et coûte environ quarante fois moins cher : ANNONCE_IA_MODEL=claude-haiku-5-5
const MODELE = process.env.ANNONCE_IA_MODEL || "claude-opus-5-6";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["trouve"],
  properties: {
    trouve: { type: "boolean", description: "true si la page décrit bien un bien immobilier à vendre avec un prix" },
    type: { type: ["string", "null"], enum: ["appartement", "maison", null] },
    prix: { type: ["number", "null"], description: "Prix de vente en euros, hors frais d'agence si distingué" },
    surface: { type: ["number", "null"], description: "Surface habitable en m²" },
    pieces: { type: ["number", "null"], description: "Nombre de pièces" },
    ville: { type: ["string", "null"], description: "Commune, avec l'arrondissement s'il est précisé" },
    codePostal: { type: ["string", "null"] },
    chargesCoproMensuelles: { type: ["number", "null"], description: "Charges de copropriété en euros par mois, seulement si l'annonce les donne" },
    taxeFonciere: { type: ["number", "null"], description: "Taxe foncière annuelle en euros, seulement si l'annonce la donne" },
    loyerMensuel: { type: ["number", "null"], description: "Loyer mensuel en euros, seulement si le bien est déjà loué ou si l'annonce l'estime" },
    meuble: { type: ["boolean", "null"] },
    dpe: { type: ["string", "null"], description: "Classe énergétique de A à G" },
    titre: { type: ["string", "null"], description: "Intitulé court du bien" },
  },
} as const;

interface Sortie {
  trouve: boolean;
  type?: string | null;
  prix?: number | null;
  surface?: number | null;
  pieces?: number | null;
  ville?: string | null;
  codePostal?: string | null;
  chargesCoproMensuelles?: number | null;
  taxeFonciere?: number | null;
  loyerMensuel?: number | null;
  meuble?: boolean | null;
  dpe?: string | null;
  titre?: string | null;
}

const CONSIGNE = `Tu lis une annonce immobilière française et tu en extrais les caractéristiques du bien.

Règles :
- Ne renseigne un champ que si l'annonce le donne vraiment. Dans le doute, laisse null : une valeur inventée fausserait la simulation financière du client.
- Le prix est celui du bien à vendre. Ignore les prix au m², les prix d'autres annonces de la page, les mensualités de crédit et les montants publicitaires.
- Les charges de copropriété sont mensuelles. Si l'annonce les donne à l'année, divise par douze.
- « Charges comprises » dans un loyer n'est pas un montant de charges : laisse null.
- Si la page est une liste de plusieurs annonces, une page d'erreur, un captcha ou une page de connexion, réponds trouve: false.`;

/** Convertit un nombre quel que soit son format, en refusant l'absurde. */
const borne = (v: unknown, min: number, max: number): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};

/**
 * Lit une annonce à partir du contenu d'une page (HTML ou texte collé).
 * Renvoie null si la lecture n'aboutit pas : l'appelant garde alors sa propre
 * extraction, aucune donnée inventée n'entre dans la simulation.
 */
export async function lireAnnonceIA(contenu: string, url: string, source: string): Promise<AnnonceExtraite | null> {
  if (!lectureIADisponible()) return null;

  // On n'envoie que du texte : les scripts et les styles ne portent rien d'utile
  const texte = contenu
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60000);

  if (texte.length < 80) return null;

  try {
    const client = new Anthropic({ timeout: 8500, maxRetries: 0 });
    const reponse = await client.messages.parse({
      model: MODELE,
      max_tokens: 2000,
      system: CONSIGNE,
      messages: [{
        role: "user",
        content: `Adresse de l'annonce : ${url}\n\nContenu de la page :\n\n${texte}`,
      }],
      output_config: { format: jsonSchemaOutputFormat(SCHEMA) },
    });

    // Une sortie tronquée ou refusée par le schéma ne doit pas être exploitée
    if (reponse.stop_reason !== "end_turn") return null;
    const s = reponse.parsed_output as Sortie | null;
    if (!s?.trouve) return null;

    const prix = borne(s.prix, 5000, 50_000_000);
    if (prix == null) return null;   // sans prix, l'annonce n'est pas exploitable

    const a: AnnonceExtraite = { url, source, prix };
    a.type = s.type === "maison" ? "ma" : "ap";
    a.surface = borne(s.surface, 6, 2000);
    a.pieces = borne(s.pieces, 1, 30);
    a.chargesCoproMensuelles = borne(s.chargesCoproMensuelles, 5, 3000);
    a.taxeFonciere = borne(s.taxeFonciere, 50, 50000);
    a.loyerMensuel = borne(s.loyerMensuel, 50, 50000);
    if (typeof s.meuble === "boolean") a.meuble = s.meuble;
    if (s.dpe && /^[A-G]$/i.test(s.dpe)) a.dpe = s.dpe.toUpperCase();
    if (s.titre) a.titre = s.titre.slice(0, 200);
    if (s.codePostal && /^\d{5}$/.test(s.codePostal)) a.codePostal = s.codePostal;

    // La commune est rapprochée de nos données de loyers : c'est elle qui
    // conditionne l'estimation du loyer de marché et de la taxe foncière.
    const v = trouverVille(`${s.ville ?? ""} ${a.codePostal ?? ""}`);
    if (v) { a.villeKey = v.key; a.villeLabel = v.label; }
    else if (s.ville) a.villeLabel = s.ville.slice(0, 80);

    return a;
  } catch {
    // Clé invalide, quota atteint, réseau : on retombe sur l'extraction par motifs
    return null;
  }
}
