import { computeProjection, computeResultats, type ProjectionParams, type ProjectionYear, type SimulationForm } from "./computeResultats";

// Hypothèses du simulateur, pas des limites fiscales. Une durée comptable
// se justifie par l'utilisation du bien, indépendamment de la durée du prêt.
export const DUREE_MIN_AUTO = 20;
export const DUREE_MAX_AUTO = 50;

type Reglages = Pick<ProjectionParams, "amortPct" | "amortMode" | "composants" |
  "amortDureeMobilier" | "amortDureeTravaux" | "amortDureeNotaire" | "isSaisonnier">;

/**
 * À la fin de chaque année n, les n dotations du bâtiment doivent couvrir
 * les bénéfices cumulés après les autres amortissements. Un reliquat peut
 * servir plus tard, jamais par anticipation. On vérifie donc chaque échéance.
 * Le calcul du seuil ne suppose pas que le bâtiment vaut assez pour l'atteindre.
 */
export function seuilBatiment(annees: ProjectionYear[]) {
  let solde = 0;
  let seuil = 0;
  for (const an of annees) {
    const autres = an.amortMobilier + an.amortTravaux + an.amortNotaire;
    solde += Math.max(0, an.recettes - an.chargesDeductibles) - autres;
    seuil = Math.max(seuil, solde / an.year);
  }
  return seuil;
}

export function simulerAmortissement(
  form: SimulationForm, loyerMensuel: number, reglages: Reglages, dureeManuelle: number | null,
) {
  const { amortPct, amortMode, composants, isSaisonnier, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire } = reglages;
  const calculer = (duree: number) => computeResultats(form, loyerMensuel, amortPct, amortMode, duree,
    composants, isSaisonnier, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire);
  // Les recettes, le financement et les charges sont indépendants de la durée d'amortissement.
  const initiale = dureeManuelle ?? DUREE_MAX_AUTO;
  const r = calculer(initiale);
  if (!r) return null;
  const params: ProjectionParams = {
    ...reglages, prix: Number(form.prix), travaux: Number(form.travaux) || 0,
    notaire: Number(form.notaire) || 0, mobilier: Number(form.mobilier) || 0,
    montantCredit: r.montantCredit, duree: form.duree, taux: Number(form.taux) / 100 || 0,
    loyerAnnuel: r.loyerAnnuel, chargesLocatairesAnnuel: r.chargesLocatairesAnnuel,
    chargesAnnuelles: r.chargesAnnuelles, assuranceEmprunteurAnnuel: r.assuranceEmprunteurAnnuel,
    tmi: form.tmi, amortDureeEnsemble: initiale, isMicro: false, horizon: form.duree + 1,
  };
  const horizon = r.montantCredit > 0 ? form.duree : 1;
  const premiereProjection = computeProjection(params);
  const seuil = seuilBatiment(premiereProjection.slice(0, horizon));
  const bati = params.prix * amortPct / 100;
  // Durée entière la plus longue qui couvre le seuil, sans modifier la part du
  // terrain. Si le capital s'épuise, seule la projection détermine le résultat.
  const suggestion = bati === 0 || seuil === 0 ? DUREE_MAX_AUTO
    : Math.max(DUREE_MIN_AUTO, Math.min(DUREE_MAX_AUTO, Math.floor(bati / seuil + 1e-10)));
  const duree = dureeManuelle ?? suggestion;
  const recalcul = amortMode === "ensemble" && duree !== initiale;
  const reel = recalcul ? computeProjection({ ...params, amortDureeEnsemble: duree }) : premiereProjection;
  const annees = reel.slice(0, horizon);
  const imposable = annees.find(an => an.baseImposable >= 0.005);
  return {
    duree, resultat: recalcul ? calculer(duree)! : r,
    reel, micro: computeProjection({ ...params, amortDureeEnsemble: duree, isMicro: true }),
    equilibre: { seuil, suggestion, annees, imposable, batiInsuffisant: seuil * horizon > bati + 0.005 },
  };
}

export type Equilibre = NonNullable<ReturnType<typeof simulerAmortissement>>["equilibre"];
