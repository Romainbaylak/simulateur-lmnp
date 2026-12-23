import test from "node:test";
import assert from "node:assert/strict";
import { loyerSaisonnier, occupationValide } from "../lib/revenusLocation";

test("Le prix par nuit est annualisé selon chaque hypothèse d’occupation", () => {
  for (const [taux, recettes] of [[20, 7300], [35, 12775], [40, 14600], [45, 16425]]) {
    assert.equal(Math.round(loyerSaisonnier(100, taux) * 12), recettes);
  }
  assert.equal(loyerSaisonnier(0, 35), 0);
});

test("Les trois taux doivent être renseignés et cohérents avant le calcul", () => {
  const taux = { bas: "20", moyen: "35", haut: "45" };
  assert.ok(occupationValide(taux));
  assert.ok(occupationValide({ bas: "12.5", moyen: "50", haut: "100" }));
  for (const erreur of [{ bas: "" }, { bas: "-1" }, { moyen: "0" }, { haut: "101" },
    { moyen: "18" }, { moyen: "55" }, { haut: "non renseigné" }]) {
    assert.equal(occupationValide({ ...taux, ...erreur }), false);
  }
});
