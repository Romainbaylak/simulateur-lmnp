import test from "node:test";
import assert from "node:assert/strict";
import { afficherNombre, espacesFines, lireNombre, positionCurseur } from "../lib/nombres";
import { computeResultats, type SimulationForm } from "../lib/computeResultats";
import { composantsParDefaut } from "../lib/analyseRentabilite";

test("Espaces fines insécables à chaque millier, sans arrondir les fractions", () => {
  for (const [nombre, affichage] of [
    ["", ""], ["0", "0"], ["999", "999"], ["1000", "1\u202f000"], ["1000000", "1\u202f000\u202f000"],
    ["-1250.00", "-1 250,00"], ["3200.", "3 200,"], ["0.0001", "0,0001"],
    ["123456789012345678.0070", "123 456 789 012 345 678,0070"],
  ]) {
    assert.equal(afficherNombre(nombre), affichage);
    assert.equal(lireNombre(affichage), nombre);
  }
});

test("Collage depuis des montants français et conservation des valeurs numériques brutes", () => {
  for (const texte of ["1234500.50", "1 234 500,50 €", "1 234 500,50", "1\u00a0234\u00a0500,50"]) {
    assert.equal(lireNombre(texte), "1234500.50");
  }
  for (const texte of ["1,2.3", "12a34", "100-10", "1e5"]) assert.equal(lireNombre(texte), null);
  assert.equal(espacesFines("23 000 € en 2026 à Paris 75015"), "23 000 € en 2026 à Paris 75015");
});

test("Le curseur reste au même chiffre quand les séparateurs changent", () => {
  assert.deepEqual([0, 1, 2, 4, 5, 7, 9].map(n => positionCurseur("1 234 567,8", n)), [0, 1, 3, 5, 7, 9, 11]);
});

test("Même résultat intégral avant et après affichage, pour les deux régimes et modes de location", () => {
  const projet: SimulationForm = {
    type: "ap", surface: "1200.5", villeKey: "paris-18", villeLabel: "Paris 18e",
    prix: "1000000", travaux: "22500.6", mobilier: "3850", notaire: "75000", apport: "150000",
    duree: 20, taux: "3.5", assuranceEmprunteur: "0.25", tmi: 30,
    loyer: "5250.75", chargesLoyer: "130", chargesCopro: "2100", taxeFonciere: "2400",
    assurancePNO: "3", entretienCourant: "1000", gestionLocativePct: "6", comptabilite: "1200",
  };
  const copie = { ...projet };
  for (const k of ["prix", "surface", "travaux", "mobilier", "notaire", "apport", "loyer", "chargesLoyer",
    "chargesCopro", "taxeFonciere", "entretienCourant", "comptabilite"] as const) {
    copie[k] = lireNombre(afficherNombre(projet[k]))!;
  }
  for (const saison of [true, false]) {
    const calcul = (f: SimulationForm) => computeResultats(f, Number(f.loyer), 85, "ensemble", 25, composantsParDefaut, saison);
    assert.ok(calcul(projet));
    assert.deepEqual(calcul(copie), calcul(projet));
  }
});
