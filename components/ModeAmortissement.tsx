"use client";

import { useState } from "react";
import type { Resultats, SimulationForm } from "@/lib/computeResultats";
import { composantsParDefaut, type Composant } from "@/lib/analyseRentabilite";

type Mode = "ensemble" | "composant";

interface Props {
  form: SimulationForm;
  r: Resultats;
  mode: Mode;
  choisir: (m: Mode) => void;
  part: number;
  modifierPart: (pct: number) => void;
  duree: number;
  modifierDuree: (duree: number) => void;
  composants: Composant[];
  modifierComposants: (lignes: Composant[]) => void;
  autres: { nom: string; montant: number; duree: number; modifier: (duree: number) => void }[];
  retour: () => void;
  valider: () => void;
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(n);
const champ = "text-base font-semibold bg-white border border-[#4E1F12]/25 rounded-lg px-2 py-1.5 focus:outline-[#B54B1D]";
const carte = "bg-[#FFFCF7] rounded-3xl border border-[#4E1F12]/10 p-4 sm:p-6";

function Duree({ nom, valeur, modifier, min = 1 }: {
  nom: string; valeur: number; modifier: (n: number) => void; min?: number;
}) {
  return (
    <select aria-label={"Durée · " + nom} value={valeur} onChange={e => modifier(Number(e.target.value))} className={champ}>
      {Array.from({ length: 101 - min }, (_, i) => <option key={i} value={i + min}>{i + min} {i + min === 1 ? "an" : "ans"}</option>)}
    </select>
  );
}

export default function ModeAmortissement({
  form, r, mode, choisir, part, modifierPart, duree, modifierDuree, composants, modifierComposants,
  autres, retour, valider,
}: Props) {
  // Conserver les changements intermédiaires ici pour ne jamais sauvegarder
  // une répartition incomplète dans la simulation.
  const [repartition, setRepartition] = useState(composants);
  const total = repartition.reduce((sum, c) => sum + c.pct, 0);
  const incomplet = mode === "composant" && total !== 100;
  const prix = Number(form.prix);
  const bati = prix * part / 100;
  const postes = autres.filter(p => p.montant > 0);
  const deduit = r.amortTotal - r.amortAReporter;

  function repartir(lignes: Composant[]) {
    setRepartition(lignes);
    if (lignes.reduce((sum, c) => sum + c.pct, 0) === 100) modifierComposants(lignes);
  }

  return (
    <div className="space-y-5 text-[#4E1F12] tabular-nums">
      <div className="flex flex-wrap-reverse gap-3 justify-between items-center">
        <h1 className="font-bold text-2xl md:text-3xl tracking-tight">Mode d’amortissement</h1>
        <button type="button" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]" onClick={retour}>
          ← Retour à l’analyse
        </button>
      </div>
      <section className={carte}>
        <h2 className="font-semibold text-xl">Comment répartir le prix du bâtiment ?</h2>
        <p className="mt-1 text-[#705C50] max-w-3xl">
          Chaque année, l’amortissement peut réduire la part de vos loyers soumise à l’impôt.
          Vous répartissez le coût du bâtiment sur plusieurs années, sans payer de mensualité supplémentaire.
        </p>
        <div className="grid md:grid-cols-2 gap-3 mt-5">
          {(["ensemble", "composant"] as const).map(m => {
            const actif = mode === m;
            const simple = m === "ensemble";
            return (
              <button key={m} type="button" aria-pressed={actif} onClick={() => choisir(m)}
                className={"rounded-2xl p-4 sm:p-5 text-left border-2 hover:border-[#C25424] " +
                  (actif ? "bg-[#FFF5ED] border-[#C25424]" : "bg-white border-[#4E1F12]/10")}>
                <span className="flex items-center justify-between gap-2 font-semibold text-lg">
                  {simple ? "Méthode globale" : "Par composants"}
                  <span aria-hidden="true" className={"shrink-0 rounded-full border-2 w-6 h-6 text-center text-sm " +
                    (actif ? "bg-[#AC451A] border-[#AC451A] text-white" : "border-[#4E1F12]/20")}>{actif && "✓"}</span>
                </span>
                <span className="block text-sm mt-2 text-[#705C50]">
                  {simple ? "Une seule durée pour tout le bâtiment. C’est le plus simple pour une première estimation."
                    : "Une durée par partie du bâtiment. Par exemple, la toiture peut durer moins longtemps que les murs."}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 rounded-2xl bg-[#F5F0E8] p-4">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <label htmlFor="part-bati" className="font-semibold">Part du bâtiment dans le prix d’achat</label>
            <div className="flex items-center gap-2">
              <input aria-label="Ajuster la part du bâtiment" type="range" min={0} max={100} value={part}
                onChange={e => modifierPart(Number(e.target.value))} className="w-36 sm:w-48 cursor-pointer" />
              <select id="part-bati" className={champ} value={part} onChange={e => modifierPart(Number(e.target.value))}>
                {Array.from({ length: 101 }, (_, i) => <option key={i} value={i}>{i} %</option>)}
              </select>
            </div>
          </div>
          <p className="mt-1 text-sm text-[#705C50]">Pour un achat à {euro(prix)}, la valeur estimée du bâtiment est de <strong>{euro(bati)}</strong>. Le terrain ({100 - part} %) ne s’amortit pas.</p>
          {mode === "ensemble" && (
            <div className="mt-3 pt-3 border-t border-[#4E1F12]/10 flex flex-wrap items-center gap-2 text-base sm:text-lg">
              <strong>{euro(bati)}</strong> répartis sur <Duree nom="bâtiment" min={5} valeur={duree} modifier={modifierDuree} />
              <span>soit <strong className="text-[#923B18]">{euro(r.amortBien)} par an</strong>.</span>
            </div>
          )}
        </div>
        {mode === "composant" && (
          <div className="mt-4">
            <p className="text-sm text-[#705C50]">Répartissez les {euro(bati)} entre les cinq parties. Leurs parts doivent faire 100 % au total.</p>
            {repartition.map((c, i) => {
              const valeur = bati * c.pct / 100;
              const changer = (modif: Partial<Composant>) => repartir(repartition.map((ligne, j) => i === j ? { ...ligne, ...modif } : ligne));
              return (
                <div key={c.label} className="grid gap-2 sm:grid-cols-[1.4fr_1.7fr_1fr] items-center py-3 border-b border-[#4E1F12]/10">
                  <div className="text-sm font-semibold">{c.label}<span className="ml-2 font-normal text-[#705C50]">{euro(valeur)}</span></div>
                  <div className="flex flex-wrap gap-2 sm:justify-center items-center text-sm">
                    <select className={champ} aria-label={"Part · " + c.label} value={c.pct} onChange={e => changer({ pct: Number(e.target.value) })}>
                      {Array.from({ length: 101 }, (_, n) => <option key={n} value={n}>{n} %</option>)}
                    </select>
                    sur <Duree nom={c.label} valeur={c.duree} modifier={n => changer({ duree: n })} />
                  </div>
                  <strong className="sm:text-right">{euro(valeur / c.duree)} /an</strong>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-sm">
              <p role="status" className={incomplet ? "text-[#923B18] font-bold" : "text-[#175639] font-semibold"}>
                {total === 100 ? "100 % répartis" : total < 100 ? "Il reste " + (100 - total) + " % à répartir." : "Retirez " + (total - 100) + " points pour revenir à 100 %."}
              </p>
              <button type="button" className="underline underline-offset-4" onClick={() => repartir(composantsParDefaut)}>Rétablir la répartition initiale</button>
            </div>
          </div>
        )}
        {postes.length > 0 && (
          <details className="mt-4 pt-4 border-t border-[#4E1F12]/10">
            <summary className="cursor-pointer text-[#923B18] font-semibold text-sm">Autres amortissements inclus · {euro(r.amortMobilier + r.amortTravaux + r.amortNotaire)} /an</summary>
            {postes.map(p => (
              <div key={p.nom} className="flex gap-2 flex-wrap items-center justify-between text-sm mt-3">
                <span className="w-full sm:w-1/3">{p.nom} · {euro(p.montant)}</span>
                <Duree nom={p.nom} min={3} valeur={p.duree} modifier={p.modifier} />
                <strong className="sm:w-1/3 text-right">{euro(p.montant / p.duree)} /an</strong>
              </div>
            ))}
          </details>
        )}
      </section>
      {!incomplet && (
        <section className="bg-[#E7F1E9] text-[#175639] border border-[#1A6246]/20 rounded-2xl p-4 sm:p-6" aria-live="polite">
          <h2 className="font-semibold text-xl mb-3">Ce que vous déduisez la première année</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            {([["Amortissement calculé", r.amortTotal], ["Déduit cette année", deduit], ["Gardé pour plus tard", r.amortAReporter]] as const).map(([label, montant]) => (
              <div key={label} className="flex sm:block items-center justify-between gap-2">
                <span className="text-sm">{label}</span>
                <strong className="block text-lg sm:text-2xl">{euro(montant)}</strong>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm">{r.resultatAvantAmort <= 0
            ? "Vos charges déductibles couvrent déjà vos recettes. Vous gardez donc tout l’amortissement pour les années suivantes."
            : <>Il reste {euro(r.resultatAvantAmort)} de recettes après les charges déductibles. L’amortissement ramène le montant imposable à <strong>{euro(r.baseImposableReel)}</strong>.</>}</p>
          <div className="flex flex-wrap gap-x-8 gap-y-2 border-t border-[#175639]/20 pt-3 mt-3">
            <span>Impôt estimé <strong>{euro(r.impotReel)} /an</strong></span>
            <span>Cash-flow <strong>{euro(r.cashflowReelMensuel)} /mois</strong></span>
          </div>
        </section>
      )}
      <button type="button" onClick={valider} disabled={incomplet}
        className="block mx-auto w-full max-w-lg rounded-2xl bg-[#B54B1D] hover:bg-[#A94319] py-4 px-6 text-lg font-bold text-white disabled:opacity-50">
        Valider la simulation →
      </button>
    </div>
  );
}
