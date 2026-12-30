import test from "node:test";
import assert from "node:assert/strict";
import { composantsParDefaut, indicateurs } from "../lib/analyseRentabilite";
import { bilanDansLeTemps } from "../lib/bilanSimulation";
import type { SimulationForm } from "../lib/computeResultats";
import { simulerAmortissement } from "../lib/equilibreAmortissement";

function exemple(champs: Partial<SimulationForm> = {}, saison = false) {
  const form: SimulationForm = {
    type: "ap", surface: "24", villeKey: "paris-18", villeLabel: "Paris 18e",
    prix: "195000", travaux: "", mobilier: "", notaire: "14625", apport: "0",
    duree: 20, taux: "3.5", assuranceEmprunteur: "0.25", tmi: 30,
    loyer: "845", chargesLoyer: "", chargesCopro: "864", taxeFonciere: "260",
    assurancePNO: "3", entretienCourant: "", gestionLocativePct: "", comptabilite: "600", ...champs,
  };
  return simulerAmortissement(form, Number(form.loyer), {
    amortPct: 85, amortMode: "ensemble", composants: composantsParDefaut, isSaisonnier: saison,
    amortDureeMobilier: 10, amortDureeTravaux: 20, amortDureeNotaire: 25,
  }, null)!;
}

test("Bilan d'un prêt sur 20 ans : cumul sans arrondi intermédiaire et année après le prêt distincte", () => {
  const { resultat, reel } = exemple();
  const { annees, apres, fraisFinanciers } = bilanDansLeTemps(reel, 20, true);
  assert.equal(annees.length, 20);
  assert.equal(Math.round(annees[0].cashflowMensuel), -583);
  assert.equal(Math.round(annees[9].cumul), -70011);
  assert.equal(Math.round(annees[19].cumul), -140023);
  assert.equal(Math.round(annees[19].capitalRembourseCumul), resultat.montantCredit);
  assert.equal(Math.round(fraisFinanciers), 92634);
  assert.equal(apres?.year, 21);
  assert.equal(Math.round(apres!.cashflowMensuel), 676);
});

test("Le changement d'impôt après le prêt est pris en compte, le cumul suit chaque année du régime retenu", () => {
  const { resultat, reel, micro } = exemple({ loyer: "1600", chargesLoyer: "55", mobilier: "4000", duree: 17 });
  for (const regime of ["reel", "micro"] as const) {
    const { annees, apres } = bilanDansLeTemps(regime === "reel" ? reel : micro, 17, true);
    const { cashflow } = indicateurs(resultat, regime);
    assert.ok(Math.abs(annees[0].cashflowMensuel - cashflow) < 1e-6);
    assert.ok(Math.abs(annees[16].cumul - annees.reduce((s, an) => s + an.cashflowAnnuel, 0)) < 1e-6);
    assert.equal(apres!.cashflowAnnuel, resultat.recettesAnnuelles - resultat.chargesAnnuelles - apres!.impot);
    if (regime === "reel") {
      assert.ok(apres!.impot > annees[16].impot);
      assert.ok(annees[16].cumul < cashflow * 12 * 17);
    }
  }
});

test("Achat comptant en saisonnier : aucune fin de prêt fictive, Micro-BIC sur les recettes après abattement", () => {
  const { micro } = exemple({ apport: "300000", loyer: "2000" }, true);
  const { annees, apres, fraisFinanciers } = bilanDansLeTemps(micro, 20, false);
  assert.equal(apres, undefined);
  assert.equal(fraisFinanciers, 0);
  assert.equal(annees[0].baseImposable, 16800);
  assert.ok(annees.every(an => an.capitalRembourseCumul === 0 && an.cumul > 0));
});
