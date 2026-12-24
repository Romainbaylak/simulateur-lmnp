import type { Resultats } from "./computeResultats";

export type Regime = "reel" | "micro";

// Le choix suit les flux non arrondis. L’économie affichée correspond
// à la différence entre les deux impôts annuels affichés à l’euro.
export function comparerRegimes(r: Pick<Resultats, "impotReel" | "impotBIC" | "cashflowReelMensuel" | "cashflowBICMensuel">) {
  const difference = r.cashflowReelMensuel - r.cashflowBICMensuel;
  const meilleur: Regime | null = difference > 0 ? "reel" : difference < 0 ? "micro" : null;
  const economie = Math.abs(Math.round(r.impotBIC) - Math.round(r.impotReel));
  return { meilleur, economie };
}

export function indicateurs(r: Resultats, regime: Regime) {
  const reel = regime === "reel";
  return {
    rendement: reel ? r.rendementNetReel : r.rendementNetBIC,
    cashflow: reel ? r.cashflowReelMensuel : r.cashflowBICMensuel,
    impot: reel ? r.impotReel : r.impotBIC,
    emprunt: r.creditAnnuel + r.assuranceEmprunteurAnnuel,
    charges: r.chargesAnnuelles,
  };
}

export type Composant = { label: string; pct: number; duree: number };

export const composantsParDefaut: Composant[] = [
  { label: "Bâti / Gros œuvre", pct: 45, duree: 40 },
  { label: "Toiture", pct: 15, duree: 25 },
  { label: "Aménagement intérieur", pct: 20, duree: 15 },
  { label: "Électricité", pct: 10, duree: 20 },
  { label: "Étanchéité", pct: 10, duree: 20 },
];
