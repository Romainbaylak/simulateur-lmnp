import test from "node:test";
import assert from "node:assert/strict";
import { comparerRegimes, composantsParDefaut, indicateurs } from "../lib/analyseRentabilite";
import { computeProjection, computeResultats, type SimulationForm } from "../lib/computeResultats";
import { loyerSaisonnier } from "../lib/revenusLocation";

const formulaire: SimulationForm = {
  type: "ap", surface: "38.2", villeKey: "paris-13", villeLabel: "Paris 13e",
  prix: "487234", travaux: "", mobilier: "", notaire: "12181", apport: "32000",
  duree: 20, taux: "3.5", assuranceEmprunteur: "0.25", tmi: 30,
  loyer: "990", chargesLoyer: "", chargesCopro: "1220", taxeFonciere: "420",
  assurancePNO: "3", entretienCourant: "", gestionLocativePct: "", comptabilite: "600",
};

function resultat(modifs: Partial<SimulationForm> = {}, nuitee = 0) {
  const f = { ...formulaire, ...modifs };
  const mensuel = nuitee ? loyerSaisonnier(nuitee, 60) : Number(f.loyer);
  return computeResultats(f, mensuel, 85, "ensemble", 25, [], !!nuitee)!;
}

test("Les montants laissés vides n’ajoutent aucun coût, la prime suit les revenus", () => {
  const r = resultat();
  assert.equal(r.investTotal, 487234 + 12181);
  assert.equal(r.amortMobilier, 0);
  assert.equal(r.autresCharges, 600 + 356.4);
  const avec = resultat({ mobilier: "4000", entretienCourant: "360" });
  assert.equal(avec.investTotal, r.investTotal + 4000);
  assert.equal(avec.chargesAnnuelles, r.chargesAnnuelles + 360);
  assert.equal(resultat({ assurancePNO: "4" }, 100).autresCharges, 600 + 876);
});

test("Seuls les postes en pourcentage font varier les charges avec le loyer hors charges", () => {
  const variation = (assurancePNO: string, gestionLocativePct: string) => {
    const charges = (loyer: string) => resultat({ loyer, assurancePNO, gestionLocativePct }).chargesAnnuelles;
    return (charges("1100") - charges("1000")) / 12;
  };
  assert.equal(variation("3", ""), 3);
  assert.equal(variation("3", "7"), 10);
  assert.equal(variation("", ""), 0);
});

test("Les flux des indicateurs se réconcilient avec le cash-flow des deux régimes", () => {
  const r = resultat({ chargesLoyer: "50" });
  assert.equal(r.recettesAnnuelles, r.loyerAnnuel + 600);
  for (const regime of ["micro", "reel"] as const) {
    const k = indicateurs(r, regime);
    assert.equal(k.charges, 420 + 1220 + 600 + 356.4);
    assert.equal(k.emprunt, r.creditAnnuel + r.assuranceEmprunteurAnnuel);
    assert.ok(Math.abs(k.cashflow * 12 - (r.recettesAnnuelles - k.emprunt - k.charges - k.impot)) < 0.001);
    assert.equal(k.rendement, regime === "micro" ? r.rendementNetBIC : r.rendementNetReel);
  }
});

test("La recommandation tient compte de l’impôt de la première année, y compris au Micro-BIC et à égalité", () => {
  const aCredit = resultat();
  assert.deepEqual(comparerRegimes(aCredit), { meilleur: "reel", economie: 2887 });
  const comptant = resultat({ prix: "80000", apport: "100000", notaire: "6000", loyer: "1200" });
  assert.equal(comparerRegimes(comptant).meilleur, "micro");
  assert.deepEqual(comparerRegimes({ impotBIC: 125.1, impotReel: 125.1, cashflowReelMensuel: 100, cashflowBICMensuel: 100 }), { meilleur: null, economie: 0 });
});

test("Moduler le loyer et la durée actualise les charges, les mensualités et les deux régimes", () => {
  const avant = resultat();
  const loyer = resultat({ loyer: "1190" });
  const duree = resultat({ duree: 25 });
  assert.equal(loyer.chargesAnnuelles - avant.chargesAnnuelles, 72);
  assert.ok(duree.creditAnnuel < avant.creditAnnuel);
  assert.equal(duree.montantCredit, avant.montantCredit);
  for (const regime of ["micro", "reel"] as const) {
    assert.ok(indicateurs(loyer, regime).cashflow > indicateurs(avant, regime).cashflow);
    assert.ok(indicateurs(duree, regime).cashflow > indicateurs(avant, regime).cashflow);
  }
  assert.notEqual(comparerRegimes(loyer).economie, comparerRegimes(avant).economie);
});

test("La projection rejoint la synthèse puis retire le prêt et son assurance dès la première année sans emprunt", () => {
  for (const duree of [7, 17, 30]) {
    const r = resultat({ duree });
    for (const regime of ["micro", "reel"] as const) {
      const projection = computeProjection({
        prix: Number(formulaire.prix), mobilier: 0, travaux: 0, notaire: Number(formulaire.notaire),
        montantCredit: r.montantCredit, duree, taux: Number(formulaire.taux) / 100, tmi: formulaire.tmi,
        loyerAnnuel: r.loyerAnnuel, chargesLocatairesAnnuel: r.chargesLocatairesAnnuel,
        chargesAnnuelles: r.chargesAnnuelles, assuranceEmprunteurAnnuel: r.assuranceEmprunteurAnnuel,
        amortPct: 85, amortMode: "ensemble", amortDureeEnsemble: 25, composants: [],
        amortDureeMobilier: 10, amortDureeTravaux: 20, amortDureeNotaire: 25,
        isMicro: regime === "micro", isSaisonnier: false, horizon: duree + 5,
      });
      assert.ok(Math.abs(projection[0].cashflowMensuel - indicateurs(r, regime).cashflow) < 1e-8);
      assert.ok(projection[duree - 1].creditAnnuel > 0);
      assert.ok(projection[duree - 1].assuranceEmprunteur > 0);
      for (const annee of projection.slice(duree)) {
        assert.equal(annee.creditAnnuel, 0);
        assert.equal(annee.assuranceEmprunteur, 0);
        assert.equal(annee.cashflowAnnuel, r.recettesAnnuelles - r.chargesAnnuelles - annee.impot);
      }
    }
  }
});

test("Le meilleur cash-flow départage les régimes même si les impôts affichés sont identiques", () => {
  const valeurs = { impotBIC: 500.1, impotReel: 500.4, cashflowBICMensuel: -200, cashflowReelMensuel: -200.025 };
  assert.deepEqual(comparerRegimes(valeurs), { meilleur: "micro", economie: 0 });
  assert.equal(comparerRegimes({ ...valeurs, cashflowReelMensuel: -199.90 }).meilleur, "reel");
});

test("Au réel la part du terrain est exclue et la déduction est plafonnée au bénéfice disponible", () => {
  const projet = { ...formulaire, prix: "200000", apport: "220000", notaire: "10000", mobilier: "4000", travaux: "6000" };
  const global = computeResultats(projet, 800, 80, "ensemble", 25, composantsParDefaut)!;
  assert.equal(global.amortBien, 6400);
  assert.equal(global.amortTotal, 6400 + 400 + 300 + 400);
  assert.equal(global.baseImposableReel, 0);
  assert.ok(global.amortAReporter > 0);
  assert.equal(global.amortTotal - global.amortAReporter, global.resultatAvantAmort);
  const aCredit = resultat();
  assert.ok(aCredit.resultatAvantAmort < 0);
  assert.equal(aCredit.amortAReporter, aCredit.amortTotal);
});

test("Les cinq composants couvrent le bâtiment et leurs durées modifient seulement la fiscalité au réel", () => {
  assert.equal(composantsParDefaut.reduce((s, c) => s + c.pct, 0), 100);
  const projet = { ...formulaire, prix: "200000", apport: "250000" };
  const parPartie = computeResultats(projet, 2000, 80, "composant", 25, composantsParDefaut)!;
  const modifie = composantsParDefaut.map(c => c.label === "Toiture" ? { ...c, duree: 20 } : c);
  const toiture = computeResultats(projet, 2000, 80, "composant", 25, modifie)!;
  assert.equal(toiture.amortBien - parPartie.amortBien, 240);
  assert.equal(toiture.cashflowBICMensuel, parPartie.cashflowBICMensuel);
  assert.ok(toiture.cashflowReelMensuel > parPartie.cashflowReelMensuel);
});
