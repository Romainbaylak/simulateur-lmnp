import type { Resultats } from "./computeResultats";

export type Regime = "reel" | "micro";

// Les deux scénarios utilisent les mêmes dépenses. Seul l'impôt change.
// Comparer à l'euro affiché évite d'annoncer un avantage invisible.
export function comparerRegimes(r: Pick<Resultats, "impotReel" | "impotBIC">) {
  const difference = Math.round(r.impotBIC) - Math.round(r.impotReel);
  const meilleur: Regime | null = difference > 0 ? "reel" : difference < 0 ? "micro" : null;
  return { meilleur, economie: Math.abs(difference) };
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
