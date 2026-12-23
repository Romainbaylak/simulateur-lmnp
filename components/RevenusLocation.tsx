"use client";

import { useState } from "react";
import { occupationValide, type Occupation } from "@/lib/revenusLocation";

type Props = {
  bien: string;
  montant: string;
  modifierMontant: (valeur: string) => void;
  occupation?: Occupation;
  modifierOccupation: (cle: keyof Occupation, valeur: string) => void;
  estime: boolean;
  annonce: boolean;
  plafond: number;
  nbEstimations: number;
  voirEstimations: () => void;
  modifierBien: () => void;
};

const taux = [["bas", "Bas"], ["moyen", "Moyen"], ["haut", "Haut"]] as const;

export default function RevenusLocation({
  bien, montant, modifierMontant, occupation, modifierOccupation, estime, annonce,
  plafond, nbEstimations, voirEstimations, modifierBien,
}: Props) {
  const [edition, setEdition] = useState(false);
  const titre = occupation ? "Prix moyen par nuitée"
    : estime ? "Loyer mensuel estimé" : annonce ? "Loyer de l’annonce" : "Loyer mensuel";
  const valide = Number(montant) > 0;
  const valeur = Number(montant).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

  return (
    <section aria-labelledby="titre-revenu" className="rounded-3xl bg-[#FFFCF7] shadow-[0_6px_28px_rgba(70,31,16,0.07)] border border-[#4E1F12]/10 overflow-hidden text-[#4E1F12] mb-7">
      <div className="px-4 sm:px-7 py-5 sm:py-6">
        <div className="flex items-center justify-between gap-3 text-sm text-[#705C50]">
          <span>{bien}</span>
          <button type="button" onClick={modifierBien} className="shrink-0 font-medium underline underline-offset-4 text-[#803B20] hover:text-[#C25424]">
            Modifier le projet
          </button>
        </div>
        <div className="text-center max-w-lg mx-auto mt-5">
          <h1 id="titre-revenu" className="text-lg font-medium tracking-tight">{titre}</h1>
          <div className={`mt-2 flex justify-center items-baseline gap-2 font-bold leading-tight tracking-tight text-[clamp(2rem,10vw,4rem)] ${estime ? "text-[#215887]" : ""}`}>
            {occupation || edition || !valide ? (
              <input aria-label={occupation ? "Prix par nuit en euros" : "Loyer mensuel hors charges en euros"}
                type="number" inputMode="decimal" min="0.01" step="0.01" value={montant}
                placeholder={occupation ? "Ex. 90" : "Ex. 850"}
                onChange={e => { setEdition(true); modifierMontant(e.target.value); }}
                onBlur={() => setEdition(false)}
                onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                autoFocus={edition} onFocus={e => e.currentTarget.select()}
                className="w-[4em] min-w-0 max-w-[65%] px-1 text-center bg-transparent border-b-2 border-[#C25424] focus:outline-none focus:border-[#4E1F12] placeholder:text-[#AA978B] placeholder:font-normal [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
            ) : (
              <button type="button" aria-label={`Modifier le ${titre.toLowerCase()} de ${valeur} euros`}
                onClick={() => setEdition(true)} className="inline-flex items-center gap-1.5 border-b-2 border-transparent hover:border-current">
                {valeur} €
                <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
                  <path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 21h7" />
                </svg>
              </button>
            )}
            {(occupation || edition || !valide) && <span>€</span>}
            <span className="shrink-0 text-base sm:text-lg font-medium tracking-normal text-[#705C50]">{occupation ? "/ nuit" : "/ mois"}</span>
          </div>
          {occupation ? (
            <fieldset className="mt-6">
              <legend className="w-full text-sm font-medium">Taux d’occupation</legend>
              <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-2">
                {taux.map(([cle, nom]) => (
                  <label key={cle} className="text-xs text-[#705C50]">
                    {nom}
                    <span className="flex justify-center items-center gap-1 mt-1 py-2 text-base bg-[#F5F0E8] text-[#4E1F12] rounded-xl focus-within:ring-2 focus-within:ring-[#C25424]">
                      <input type="number" inputMode="decimal" min="0.01" max="100" step="any"
                        aria-label={`Taux d’occupation ${nom.toLowerCase()} (%)`} value={occupation[cle]}
                        onChange={e => modifierOccupation(cle, e.target.value)}
                        className="w-[4ch] text-center bg-transparent font-semibold focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />%
                    </span>
                  </label>
                ))}
              </div>
              {occupationValide(occupation) ? (
                <p className="text-sm mt-3 text-[#705C50]">Scénario moyen · {Math.round(Number(occupation.moyen) * 3.65)} nuits par an</p>
              ) : (
                <p className="text-sm mt-3 text-[#8A2E20]" role="alert">Indiquez trois taux croissants, supérieurs à 0 et jusqu’à 100 %.</p>
              )}
            </fieldset>
          ) : (
            <>
              <p className="text-sm text-[#705C50]">Hors charges</p>
              <input aria-label="Ajuster le loyer" type="range" min={1} max={Math.max(plafond, Number(montant))} step={1}
                value={valide ? Number(montant) : 1} className="mt-3 w-full cursor-pointer"
                onChange={e => { setEdition(false); modifierMontant(e.target.value); }} />
            </>
          )}
          {!valide && <p role="status" className="text-sm mt-3 text-[#803B20]">
            {occupation ? "Indiquez votre prix par nuit" : "Indiquez votre loyer"} pour afficher l’analyse.
          </p>}
        </div>
      </div>
      {nbEstimations > 0 && (
        <button type="button" onClick={voirEstimations}
          className="w-full py-3 px-4 text-sm bg-[#E8EFF5] hover:bg-[#DEEAF4] text-[#215887] font-medium">
          {nbEstimations} montant{nbEstimations > 1 ? "s estimés" : " estimé"} · <span className="underline underline-offset-2">Voir le détail</span>
        </button>
      )}
    </section>
  );
}
