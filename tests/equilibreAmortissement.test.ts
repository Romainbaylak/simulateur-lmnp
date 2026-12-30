import test from "node:test";
import assert from "node:assert/strict";
import { composantsParDefaut } from "../lib/analyseRentabilite";
import type { SimulationForm } from "../lib/computeResultats";
import { DUREE_MAX_AUTO, DUREE_MIN_AUTO, simulerAmortissement } from "../lib/equilibreAmortissement";

const form: SimulationForm = {
  type: "ap", surface: "24", villeKey: "paris-18", villeLabel: "Paris 18e",
  prix: "195000", travaux: "", mobilier: "", notaire: "14625", apport: "0",
  duree: 20, taux: "3.5", assuranceEmprunteur: "0.25", tmi: 30,
  loyer: "1000", chargesLoyer: "", chargesCopro: "770", taxeFonciere: "360",
  assurancePNO: "3", entretienCourant: "", gestionLocativePct: "", comptabilite: "600",
};
const options = {
  amortPct: 85, amortMode: "ensemble" as "ensemble" | "composant", composants: composantsParDefaut,
  isSaisonnier: false, amortDureeMobilier: 10, amortDureeTravaux: 20, amortDureeNotaire: 25,
};
function projet(champs: Partial<SimulationForm> = {}, params: Partial<typeof options> = {}, duree: number | null = null) {
  const f = { ...form, ...champs };
  return simulerAmortissement(f, Number(f.loyer), { ...options, ...params }, duree)!;
}

test("Le réglage automatique couvre chaque année du prêt et retient la durée entière la plus longue possible", () => {
  const { duree, resultat, equilibre, reel } = projet();
  assert.ok(duree > DUREE_MIN_AUTO && duree < DUREE_MAX_AUTO);
  assert.equal(equilibre.annees.length, form.duree);
  assert.equal(reel.length, form.duree + 1);
  assert.equal(equilibre.imposable, undefined);
  assert.ok(equilibre.annees.every(an => an.baseImposable === 0));
  assert.equal(resultat.amortBien, 165750 / duree);
  assert.ok(resultat.amortBien >= equilibre.seuil);
  assert.ok(165750 / (duree + 1) < equilibre.seuil);
  assert.ok(projet({}, {}, duree + 1).equilibre.imposable);
  assert.ok(reel[0].reportSortant > 0);
  assert.ok(reel[19].amortImpute > reel[19].amortDotation);
  assert.equal(reel[20].creditAnnuel, 0);
  assert.equal(reel[0].amortBien, resultat.amortBien);
});

test("Au taux zéro, seule la base hors terrain se répartit et l’amortissement du mobilier s’arrête à son terme", () => {
  const f = { prix: "200000", loyer: "800", taux: "0", notaire: "0", mobilier: "4000", travaux: "6000",
    chargesCopro: "", chargesLoyer: "50", taxeFonciere: "600", assurancePNO: "", assuranceEmprunteur: "", comptabilite: "600" };
  const { equilibre, duree, reel } = projet(f, { amortPct: 85, amortDureeMobilier: 5 });
  // 9 000 € par an avant amortissement. 4 000 € de mobilier et 6 000 € de travaux en 20 ans.
  assert.equal(equilibre.seuil, 8500);
  assert.equal(duree, 20);
  assert.equal(reel[4].amortMobilier, 800);
  assert.equal(reel[5].amortMobilier, 0);
  assert.equal(reel[19].reportSortant, 0);
  assert.equal(equilibre.imposable, undefined);
  assert.equal(projet(f, { amortPct: 80 }).equilibre.batiInsuffisant, true);
});

test("Les réglages manuels survivent au changement de loyer et de part, sans changer l’objectif", () => {
  const simulation = projet({ loyer: "1100" }, { amortPct: 75 }, 75);
  assert.equal(simulation.duree, 75);
  assert.equal(simulation.resultat.amortBien, 1950);
  assert.equal(simulation.equilibre.seuil, projet({ loyer: "1100" }).equilibre.seuil);
  assert.ok(simulation.equilibre.imposable);
  assert.ok(projet({}, { amortPct: 75 }).duree < projet().duree);
  assert.ok(projet({ loyer: "1100" }).duree < projet().duree);
  assert.ok(projet({ duree: 15 }).equilibre.seuil !== projet().equilibre.seuil);
});

test("Le bâtiment épuisé avant la fin du crédit ne permet jamais de promettre zéro impôt", () => {
  const { equilibre, reel } = projet({ duree: 30, loyer: "1200" }, {}, 10);
  assert.ok(equilibre.batiInsuffisant);
  assert.equal(reel[10].amortBien, 0);
  assert.ok(equilibre.imposable && equilibre.imposable.year > 10);
  assert.ok(equilibre.imposable.baseImposable > 0);
  assert.equal(projet({ loyer: "3000" }).duree, DUREE_MIN_AUTO);
  assert.equal(projet({ loyer: "3000" }).equilibre.imposable?.year, 1);
  assert.ok(projet({}, { amortPct: 0 }).equilibre.imposable);
});

test("Quand les charges suffisent, aucun amortissement du bâti n’est requis", () => {
  const { equilibre, duree } = projet({ loyer: "100" });
  assert.equal(equilibre.seuil, 0);
  assert.equal(equilibre.imposable, undefined);
  assert.equal(duree, DUREE_MAX_AUTO);
});

test("Un achat comptant utilise seulement la première année comme repère", () => {
  const { equilibre, resultat } = projet({ apport: "300000" });
  assert.equal(equilibre.annees.length, 1);
  assert.equal(equilibre.seuil, resultat.resultatAvantAmort - resultat.amortNotaire);
  assert.equal(equilibre.imposable?.baseImposable, resultat.baseImposableReel);
});

test("Par composants, la projection suit chaque durée et le seuil reste comparable", () => {
  const { reel, micro, resultat, equilibre } = projet({}, { amortMode: "composant", isSaisonnier: true });
  assert.equal(equilibre.seuil, projet().equilibre.seuil);
  assert.equal(reel[0].amortBien, resultat.amortBien);
  assert.ok(reel[15].amortBien < reel[14].amortBien);
  assert.equal(micro[0].impot, resultat.impotBIC);
  assert.equal(reel[0].impot, resultat.impotReel);
});
