import type { ProjectionYear } from "./computeResultats";

// Le cumul décrit les flux locatifs depuis l'achat, hors apport et revente.
// Le capital remboursé est déjà compris dans les mensualités.
export function bilanDansLeTemps(projection: ProjectionYear[], duree: number, credit: boolean) {
  let cumul = 0;
  let fraisFinanciers = 0;
  const annees = projection.slice(0, duree).map(an => {
    cumul += an.cashflowAnnuel;
    fraisFinanciers += an.interets + an.assuranceEmprunteur;
    return { ...an, cumul };
  });
  return { annees, fraisFinanciers, apres: credit ? projection[duree] : undefined };
}
