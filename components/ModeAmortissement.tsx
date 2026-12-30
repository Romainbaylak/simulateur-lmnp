"use client";

import { useState } from "react";
import { DUREE_MIN_AUTO, DUREE_MAX_AUTO, type Equilibre } from "@/lib/equilibreAmortissement";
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
  modifierDuree: (duree: number | null) => void;
  automatique: boolean;
  equilibre: Equilibre;
  saisonnier: boolean;
  composants: Composant[];
  modifierComposants: (lignes: Composant[]) => void;
  autres: { nom: string; montant: number; duree: number; modifier: (duree: number) => void }[];
  retour: () => void;
  valider: () => void;
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(n);
const champ = "text-base font-semibold bg-white border border-[#4E1F12]/25 rounded-lg px-2 py-1.5 focus:outline-[#B54B1D]";
const carte = "bg-[#FFFCF7] rounded-3xl border border-[#4E1F12]/10 p-4 sm:p-5 lg:px-6";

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
  autres, retour, valider, automatique, equilibre, saisonnier,
}: Props) {
  // Conserver les changements intermédiaires ici pour ne jamais sauvegarder
  // une répartition incomplète dans la simulation.
  const [repartition, setRepartition] = useState(composants);
  const total = repartition.reduce((sum, c) => sum + c.pct, 0);
  const incomplet = mode === "composant" && total !== 100;
  const prix = Number(form.prix);
  const bati = prix * part / 100;
  const postes = autres.filter(p => p.montant > 0);
  const { seuil, suggestion, annees, imposable, batiInsuffisant } = equilibre;
  const periode = r.montantCredit > 0 ? `sur les ${form.duree} ans du prêt` : "la première année";
  const seuilAffiche = Math.max(0, Math.ceil(seuil - 1e-8));
  const global = mode === "ensemble";

  function repartir(lignes: Composant[]) {
    setRepartition(lignes);
    if (lignes.reduce((sum, c) => sum + c.pct, 0) === 100) modifierComposants(lignes);
  }

  return (
    <div className="space-y-4 text-[#4E1F12] tabular-nums">
      <div className="flex flex-wrap-reverse gap-3 justify-between items-center">
        <h1 className="font-bold text-2xl md:text-3xl tracking-tight">Mode d’amortissement</h1>
        <button type="button" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]" onClick={retour}>
          ← Retour à l’analyse
        </button>
      </div>
      <section className={carte}>
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight">Quelle part du bien amortir&nbsp;?</h2>
        <p className="mt-1 text-sm sm:text-base text-[#705C50]">Vous amortissez le bâtiment en déduisant sa valeur sur plusieurs années. Le terrain est exclu.</p>
        <div className="mt-4 grid md:grid-cols-[1fr_1.25fr_1fr] gap-3 md:gap-6 items-stretch">
          <div className="flex flex-wrap md:flex-col justify-between md:justify-center items-baseline gap-1 rounded-2xl bg-[#4E1F12] text-white px-4 py-4 sm:px-5">
            <span className="text-sm text-[#F4DFD0]">Prix d’achat</span>
            <strong className="tracking-tight text-2xl lg:text-3xl">{euro(prix)}</strong>
          </div>
          <div className="flex flex-col justify-center">
            <div className="flex justify-between gap-2 items-center">
              <label htmlFor="part-bati" className="font-semibold">Part du bâtiment</label>
              <select id="part-bati" className={champ} value={part} onChange={e => modifierPart(Number(e.target.value))}>
                {Array.from({ length: 101 }, (_, i) => <option key={i} value={i}>{i} %</option>)}
              </select>
            </div>
            <input aria-label="Ajuster la part du bâtiment" aria-valuetext={part + " %"} type="range" min={0} max={100} value={part}
              onChange={e => modifierPart(Number(e.target.value))} className="w-full cursor-pointer accent-[#B54B1D] h-7" />
            <p className="text-sm text-[#705C50]">Terrain exclu · {100 - part} % · {euro(prix - bati)}</p>
          </div>
          <div className="flex flex-wrap md:flex-col justify-between md:justify-center items-baseline gap-1 rounded-2xl bg-[#E7F1E9] text-[#175639] px-4 py-4 sm:px-5">
            <span className="text-sm font-medium">À amortir</span>
            <output htmlFor="part-bati" className="font-bold tracking-tight text-2xl lg:text-3xl">{euro(bati)}</output>
          </div>
        </div>
      </section>

      <section className={carte}>
        <h2 className="text-lg sm:text-xl font-semibold tracking-tight">Comment étaler ce montant&nbsp;?</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 mt-4">
          {(["ensemble", "composant"] as const).map(m => {
            const actif = mode === m;
            return (
              <button key={m} type="button" aria-pressed={actif} onClick={() => choisir(m)}
                className={"rounded-2xl px-2 py-3 sm:px-4 text-left border-2 hover:border-[#C25424] " +
                  (actif ? "bg-[#FFF5ED] border-[#C25424]" : "bg-white border-[#4E1F12]/10")}>
                <span className="flex items-center justify-between gap-1 font-semibold text-sm sm:text-lg">
                  {m === "ensemble" ? "Méthode globale" : "Par composants"}
                  <span aria-hidden="true" className={"hidden min-[370px]:inline-block shrink-0 rounded-full border-2 w-5 h-5 text-center text-xs " +
                    (actif ? "bg-[#AC451A] border-[#AC451A] text-white" : "border-[#4E1F12]/20")}>{actif && "✓"}</span>
                </span>
                <span className="hidden sm:block text-sm mt-0.5 text-[#705C50]">
                  {m === "ensemble" ? "Une durée pour tout le bâtiment." : "Une durée pour chaque partie du bâtiment."}
                </span>
              </button>
            );
          })}
        </div>
        {global && (
          <div className="my-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex gap-2 sm:gap-3 flex-wrap items-center">
              <span className="text-sm sm:text-base font-semibold">{automatique ? "Durée proposée" : "Durée"}</span>
              <Duree nom="bâtiment" min={5} valeur={duree} modifier={modifierDuree} />
              {!automatique && <button type="button" className="text-sm font-medium text-[#923B18] underline underline-offset-4" onClick={() => modifierDuree(null)}>
                  Reprendre les {suggestion} ans proposés
                </button>}
            </div>
            <strong className="text-lg sm:text-2xl tracking-tight">{euro(r.amortBien)} <span className="text-sm font-medium">/an</span></strong>
          </div>
        )}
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
        {!incomplet && (
          <div className={"mt-4 rounded-2xl p-4 sm:px-5 " + (imposable ? "bg-[#FFF0E1] text-[#863814]" : "bg-[#E7F1E9] text-[#175639]")}>
            <div aria-live="polite">
              <div className="flex flex-wrap gap-x-6 gap-y-1 items-center justify-between">
                <h3 className="font-semibold text-base sm:text-lg">Pour viser 0 € d’impôt {periode}</h3>
                <strong className="text-2xl sm:text-3xl tracking-tight">{euro(seuilAffiche)} <span className="text-sm font-medium">/an</span></strong>
              </div>
              <p className="mt-1 text-sm">
                {seuilAffiche === 0 ? "Les charges et les autres amortissements suffisent déjà."
                  : "C’est le seuil théorique à amortir chaque année sur le bâtiment, après les autres amortissements."}
                {saisonnier && " Calcul basé sur l’occupation moyenne."}
              </p>
              <p className="mt-2 text-sm">
                {imposable ? (
                  <>
                    <strong>Premier bénéfice imposable en année {imposable.year} · {imposable.baseImposable < 1 ? "moins de 1 €" : euro(imposable.baseImposable)}.</strong>{" "}
                    {batiInsuffisant ? "La valeur du bâtiment ne suffit pas à couvrir tous les bénéfices de la période."
                      : "Seul le bénéfice restant après déduction est imposé."}
                  </>
                ) : (
                  <><strong>Impôt estimé sur ces loyers · 0 €.</strong> L’amortissement inutilisé peut servir les années suivantes.</>
                )}
              </p>
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-semibold">{annees.length > 1 ? "Voir année par année" : "Voir le calcul"}</summary>
              <p className="my-2">{r.montantCredit > 0 && Number(form.taux) > 0 && "Les intérêts du prêt diminuent, donc le bénéfice à couvrir augmente. "}La déduction inclut tous les amortissements et les reports disponibles. Seul le bénéfice restant est imposé.</p>
              <div className="max-h-64 overflow-auto rounded-xl bg-white/80">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="sticky top-0 bg-white"><tr>
                    {["Année", "Bénéfice à couvrir", "Déduction", "Reste imposable"].map(t =>
                      <th key={t} scope="col" className="px-1 sm:px-3 py-2 align-bottom font-semibold">{t}</th>)}
                  </tr></thead>
                  <tbody>{annees.map(an => (
                    <tr key={an.year} className="border-t border-[#4E1F12]/10">
                      <th scope="row" className="px-1 sm:px-3 py-2 font-medium">{an.year}</th>
                      {[Math.max(0, an.recettes - an.chargesDeductibles), an.amortImpute, an.baseImposable].map((v, i) =>
                        <td key={i} className="px-1 sm:px-3 py-2 whitespace-nowrap">{euro(v)}</td>)}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="mt-2 text-xs leading-relaxed">
                {global && bati > 0 && `La durée proposée est la plus longue qui couvre le seuil entre ${DUREE_MIN_AUTO} et ${DUREE_MAX_AUTO} ans, ou ${DUREE_MIN_AUTO} ans si le seuil est trop élevé. `}
                Loyers et charges courantes constants, hors déficits antérieurs.
              </p>
            </details>
          </div>
        )}
        {postes.length > 0 && (
          <details className="mt-4 pt-4 border-t border-[#4E1F12]/10">
            <summary className="cursor-pointer text-[#923B18] font-semibold text-sm">Autres amortissements inclus</summary>
            {postes.map(p => (
              <div key={p.nom} className="flex gap-2 flex-wrap items-center justify-between text-sm mt-3">
                <span className="w-full sm:w-1/3">{p.nom} · {euro(p.montant)}</span>
                <Duree nom={p.nom} min={3} valeur={p.duree} modifier={p.modifier} />
                <strong className="sm:w-1/3 text-right">{euro(p.montant / p.duree)} /an</strong>
              </div>
            ))}
          </details>
        )}
        <p className="mt-3 text-sm text-[#705C50]">Faites confirmer la part du bâtiment et sa durée réelle d’utilisation par votre comptable.</p>
      </section>
      <button type="button" onClick={valider} disabled={incomplet}
        className="block mx-auto w-full max-w-lg rounded-2xl bg-[#B54B1D] hover:bg-[#A94319] py-4 px-6 text-lg font-bold text-white disabled:opacity-50">
        Valider la simulation →
      </button>
    </div>
  );
}
