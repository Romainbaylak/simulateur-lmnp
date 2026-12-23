"use client";

import { useState } from "react";
import type { ChampEstimable, Estimation } from "@/lib/estimations";

interface Props {
  estimations: Estimation[];
  valeurs: Record<ChampEstimable, string>;
  modifier: (champ: ChampEstimable, valeur: string) => void;
}

function unite(champ: ChampEstimable) {
  if (champ === "assurancePNO" || champ === "gestionLocativePct") return "%";
  if (champ === "mobilier" || champ === "notaire" || champ === "travaux") return "€";
  return "€/an";
}

export default function MontantsEstimes({ estimations, valeurs, modifier }: Props) {
  const [detail, setDetail] = useState(false);
  // Le loyer a son propre éditeur au-dessus. Le prix et la surface identifient le bien.
  const postes = estimations.filter(e => !["prix", "surface", "loyer"].includes(e.champ));
  if (!postes.length) return null;

  return (
    <section aria-labelledby="titre-montants" className="mb-7 rounded-3xl border border-[#215887]/15 bg-[#EFF4F8] px-4 py-4 sm:px-7 sm:py-5 text-[#193F60]">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 id="titre-montants" className="text-xl font-semibold tracking-tight">Montants estimés</h2>
        <button type="button" aria-expanded={detail} aria-controls="postes-estimes"
          className="text-sm font-medium underline underline-offset-4 text-[#215887]" onClick={() => setDetail(!detail)}>
          {detail ? "Masquer le détail" : "Voir le détail"}
        </button>
      </div>
      <p className="text-sm mt-1 text-[#445D72]">
        Ces montants manquaient dans l’annonce. Modifiez-les ou retirez-les pour actualiser l’analyse.
      </p>
      <div id="postes-estimes" className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-x-10">
        {postes.map(({ champ, libelle, methode, valeur, affichage }) => {
          const montant = valeurs[champ];
          const uniteChamp = unite(champ);
          const pourcentage = uniteChamp === "%";
          const modifie = Number(montant) !== Number(valeur);
          const retire = !Number(montant);
          return (
            <div className="border-t border-[#215887]/15 py-2" key={champ}>
              <div className="flex items-center justify-between gap-2 min-h-10">
                <div className="min-w-0">
                  <label htmlFor={"cout-" + champ} className="block text-sm font-medium leading-tight">
                    {libelle}{pourcentage && <span className="block text-xs font-normal">En % des loyers</span>}
                  </label>
                  {modifie && (
                    <button className="text-xs underline underline-offset-2 mt-1 text-[#215887]" type="button"
                      aria-label={"Rétablir " + libelle + " à " + affichage} onClick={() => modifier(champ, valeur)}>
                      Rétablir {affichage}
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <div className={`w-[7.5rem] sm:w-32 flex items-center rounded-lg border px-2 bg-white focus-within:ring-2 focus-within:ring-[#215887] ${modifie ? "text-[#4E1F12] border-[#4E1F12]/25" : "text-[#215887] border-[#215887]/30"}`}>
                    <input id={"cout-" + champ} type="number" min="0" max={pourcentage ? 100 : undefined}
                      aria-label={libelle + " (" + uniteChamp + ")"} step="any" inputMode="decimal" value={montant}
                      className="w-full min-w-0 py-2 font-semibold text-right text-base tabular-nums bg-transparent outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      onFocus={e => e.currentTarget.select()}
                      onChange={e => {
                        const v = e.target.value;
                        if (Number(v) >= 0 && (!pourcentage || Number(v) <= 100)) modifier(champ, v);
                      }}
                      onBlur={() => { if (!montant) modifier(champ, "0"); }} />
                    <span className="ml-1 shrink-0 text-xs">{uniteChamp}</span>
                  </div>
                  <button type="button" disabled={retire} title={"Retirer " + libelle} aria-label={"Retirer " + libelle}
                    className="grid place-items-center w-9 h-10 rounded-lg text-[#49667E] hover:text-[#A13920] hover:bg-white disabled:opacity-30"
                    onClick={() => modifier(champ, "0")}>
                    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
                    </svg>
                  </button>
                </div>
              </div>
              {detail && <p className="mt-1 text-xs text-[#445D72]">{methode}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
