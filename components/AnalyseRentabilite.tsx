"use client";

import { useState, type ReactNode } from "react";
import type { Resultats } from "@/lib/computeResultats";
import { comparerRegimes, indicateurs, type Regime } from "@/lib/analyseRentabilite";
import type { Occupation } from "@/lib/revenusLocation";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(Math.round(n) || 0);
const pct = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " %";
const noms = { reel: "Régime réel simplifié", micro: "Micro-BIC" };

export function Indicateurs({ r, regime }: { r: Resultats; regime: Regime }) {
  const { rendement, cashflow, impot, emprunt, charges } = indicateurs(r, regime);
  const principaux = [
    { titre: "Rendement net", valeur: pct(rendement), note: "Après impôt · " + pct(r.rendementBrut) + " brut" },
    { titre: "Revenus annuels", valeur: euro(r.loyerAnnuel), note: "Loyers hors charges" },
    { titre: "Revenu mensuel", valeur: euro(r.loyerAnnuel / 12), note: "Moyenne hors charges" },
    { titre: "Cash-flow mensuel", valeur: euro(cashflow), note: euro(cashflow * 12) + " par an" },
  ];
  return (
    <div className="space-y-3 text-[#4E1F12] tabular-nums" aria-live="polite">
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
        {principaux.map(({ titre, valeur, note }, i) => (
          <div key={titre} className={"rounded-2xl p-3 sm:p-4 lg:p-5 border border-[#4E1F12]/10 " +
            (i === 0 ? "bg-[#4E1F12] text-[#FFFCF7]" : i === 3 ? (cashflow >= 0 ? "bg-[#E1ECE3] text-[#175639]" : "bg-[#F9E6DA] text-[#863114]") : "bg-[#FFFCF7]")}>
            <dt className="font-medium text-sm sm:text-base md:text-sm lg:text-base">{titre}</dt>
            <dd className="text-[clamp(1.35rem,3vw,2.25rem)] leading-tight mt-2 font-bold tracking-tight [overflow-wrap:anywhere]">{valeur}</dd>
            <dd className="text-xs lg:text-sm mt-1 opacity-85">{note}</dd>
          </div>
        ))}
      </dl>
      <dl className="grid sm:grid-cols-3 rounded-2xl border border-[#4E1F12]/10 bg-[#FFFCF7] divide-y sm:divide-y-0 sm:divide-x divide-[#4E1F12]/10">
        {([["Emprunt", emprunt], ["Charges", charges], ["Impôt estimé", impot]] as const).map(([titre, montant]) => (
          <div key={titre} className="flex items-baseline justify-between gap-1 flex-wrap px-3 py-3 sm:block sm:px-5 sm:py-4">
            <dt className="text-sm font-medium">{titre}</dt>
            <dd className="text-xs sm:text-sm text-[#705C50] sm:mt-1 flex items-baseline gap-x-1 flex-wrap">
              <strong className="text-base sm:text-xl text-[#4E1F12]">{euro(montant)}</strong>/an
              <span className="ml-1">· {euro(montant / 12)}/mois</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

type Reglages = {
  montant: string;
  duree: number;
  modifierMontant: (valeur: string) => void;
  modifierDuree: (annees: number) => void;
};

function ReglagesAnalyse({ montant, duree, modifierMontant, modifierDuree, saisonnier, credit }:
  Reglages & { saisonnier: boolean; credit: boolean }) {
  // Une saisie temporairement vide ne doit pas faire quitter la page d’analyse.
  const [saisie, setSaisie] = useState<string | null>(null);
  const [plafond, setPlafond] = useState(() => Math.ceil(Number(montant) * 2));
  const titre = saisonnier ? "Prix par nuit" : "Loyer hors charges";
  const unite = saisonnier ? "€/nuit" : "€/mois";
  const invalide = saisie !== null && !(Number(saisie) >= 0.01);
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-10 px-4 sm:px-5 py-3 bg-[#FFFCF7] rounded-2xl border border-[#4E1F12]/10 text-[#4E1F12]">
      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-semibold" htmlFor="loyer-analyse">{titre}</label>
          <div className="flex items-baseline gap-1 px-2 py-1 bg-white rounded-lg border border-[#4E1F12]/20 focus-within:ring-2 focus-within:ring-[#C25424]">
            <input id="loyer-analyse" type="number" inputMode="decimal" min="0.01" step="0.01"
              className="w-[8ch] font-bold text-right outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              value={saisie ?? montant} aria-invalid={invalide}
              onFocus={e => e.currentTarget.select()}
              onChange={e => {
                const v = e.currentTarget.value;
                setSaisie(v);
                if (Number(v) >= 0.01) modifierMontant(v);
              }}
              onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={() => {
                if (Number(montant) > plafond) setPlafond(Math.ceil(Number(montant) * 1.5));
                setSaisie(null);
              }} />
            <span className="text-sm">{unite}</span>
          </div>
        </div>
        <input type="range" min={1} max={Math.max(1, plafond, Number(montant))} step={1} value={montant}
          aria-label={saisonnier ? "Ajuster le prix par nuit" : "Ajuster le loyer"}
          className="block h-6 mt-1 w-full cursor-pointer accent-[#BC4D1D]"
          onChange={e => { setSaisie(null); modifierMontant(e.target.value); }} />
        {invalide && <p role="status" className="text-xs text-[#8A2E20]">Entrez un montant positif. Le calcul conserve la dernière valeur valide.</p>}
      </div>
      {credit ? (
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="duree-analyse" className="text-sm font-semibold">Durée de l’emprunt</label>
            <select id="duree-analyse" value={duree} onChange={e => modifierDuree(Number(e.target.value))}
              className="bg-white font-bold rounded-lg min-h-9 px-2 border border-[#4E1F12]/20">
              {Array.from({ length: 24 }, (_, i) => <option key={i} value={i + 7}>{i + 7} ans</option>)}
            </select>
          </div>
          <input type="range" min={7} max={30} step={1} value={duree}
            aria-label="Ajuster la durée de l’emprunt" aria-valuetext={duree + " ans"}
            className="block h-6 mt-1 w-full cursor-pointer accent-[#BC4D1D]"
            onChange={e => modifierDuree(Number(e.target.value))} />
        </div>
      ) : <p className="text-sm font-medium self-center md:text-right">Achat sans emprunt</p>}
    </div>
  );
}

function SyntheseMensuelle({ r, regime }: { r: Resultats; regime: Regime }) {
  const { rendement, cashflow, impot, emprunt, charges } = indicateurs(r, regime);
  const valeurs = [
    [r.chargesLocatairesAnnuel ? "Revenus charges comprises" : "Revenus locatifs", r.recettesAnnuelles],
    ["Emprunt", emprunt], ["Charges", charges], ["Impôt estimé", impot],
  ] as const;
  return (
    <dl aria-label="Indicateurs de la première année" aria-live="polite"
      className="grid grid-cols-2 md:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.2fr)] gap-2 lg:gap-3 text-[#4E1F12] tabular-nums">
      <div className="col-span-2 grid grid-cols-2 items-center rounded-2xl bg-[#4E1F12] text-[#FFFCF7] divide-x divide-white/25 py-3 lg:py-4">
        {([["Rendement brut", r.rendementBrut], ["Rendement net", rendement]] as const).map(([titre, taux]) => (
          <div key={titre} className="px-3 lg:px-5">
            <dt className="text-[13px] lg:text-base font-medium">{titre}</dt>
            <dd className="font-bold tracking-tight text-[clamp(1.25rem,2.4vw,1.9rem)] mt-1">
              {pct(taux)}<span className="ml-1 text-xs lg:text-sm font-medium tracking-normal">/an</span>
            </dd>
          </div>
        ))}
      </div>
      {valeurs.map(([titre, annuel]) => (
        <div key={titre} className="bg-[#FFFCF7] rounded-2xl px-3 py-2 md:p-3 lg:px-5 lg:py-4 border border-[#4E1F12]/10">
          <dt className="text-[13px] lg:text-base font-medium">{titre}</dt>
          <dd className="font-bold tracking-tight text-[clamp(1.15rem,2.4vw,1.9rem)] leading-tight mt-1 [overflow-wrap:anywhere]">
            {euro(annuel / 12)}<span className="ml-1 text-xs lg:text-sm font-medium tracking-normal">/mois</span>
          </dd>
          <dd className="text-xs lg:text-sm opacity-85 mt-1">{euro(annuel)} /an</dd>
        </div>
      ))}
      <div className={"col-start-2 row-start-2 row-span-4 md:col-start-4 md:row-start-1 md:row-span-2 flex flex-col justify-center rounded-2xl p-3 lg:p-6 border " +
        (cashflow >= 0 ? "bg-[#E1ECE3] border-[#175639]/20 text-[#175639]" : "bg-[#F9E6DA] border-[#863114]/15 text-[#863114]")}>
        <dt className="text-lg lg:text-xl font-semibold">Cash-flow</dt>
        <dd className="mt-2 text-[clamp(1.35rem,3vw,2.4rem)] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
          {euro(cashflow)}<span className="text-sm ml-1 font-medium tracking-normal">/mois</span>
        </dd>
        <dd className="mt-1 text-sm lg:text-base">{euro(cashflow * 12)} /an</dd>
        <dd className="border-t border-[#4E1F12]/15 pt-3 mt-4 text-sm leading-relaxed">
          Revenus <span className="whitespace-nowrap">− emprunt</span> <span className="whitespace-nowrap">− charges</span> <span className="whitespace-nowrap">− impôt</span>
        </dd>
      </div>
    </dl>
  );
}

function DetailFiscal({ r, abattement }: { r: Resultats; abattement: number }) {
  const commun = [
    ["Loyers hors charges", r.loyerAnnuel],
    ["Charges récupérées", r.chargesLocatairesAnnuel],
    ["Recettes annuelles", r.recettesAnnuelles],
    ["Emprunt hors assurance", r.creditAnnuel],
    ["Dont intérêts", r.interetsAnnee1],
    ["Assurance emprunteur", r.assuranceEmprunteurAnnuel],
    ["Charges hors emprunt", r.chargesAnnuelles],
  ] as const;
  return (
    <div className="mt-4 grid md:grid-cols-2 gap-3">
      {(["reel", "micro"] as const).map(regime => {
        const reel = regime === "reel";
        const { impot, cashflow } = indicateurs(r, regime);
        const lignes: ReadonlyArray<readonly [string, number]> = [
          ...commun,
          ...(reel ? [
            ["Charges déductibles", r.chargesDeductibles],
            ["Amortissement déduit", r.amortTotal - r.amortAReporter],
            ["Amortissement reporté", r.amortAReporter],
          ] as const : [
            ["Abattement de " + abattement + " %", r.recettesAnnuelles - r.baseBIC],
          ] as const),
        ];
        return (
          <div key={regime} className="rounded-2xl overflow-hidden border border-[#4E1F12]/15 bg-white flex flex-col">
            <table className="w-full text-sm tabular-nums h-full">
              <caption className="text-left text-base font-semibold px-4 py-3 bg-[#F5F0E8]">{noms[regime]}</caption>
              <tbody>
                {lignes.map(([nom, montant]) => (
                  <tr key={nom} className="border-b border-[#4E1F12]/10">
                    <th scope="row" className="text-left font-normal pl-3 sm:pl-4 py-2">{nom}</th>
                    <td className="text-right font-medium px-3 sm:px-4 whitespace-nowrap">{euro(montant)}</td>
                  </tr>
                ))}
                {!reel && <tr className="hidden md:table-row"><td colSpan={2} className="h-[74px] p-3 text-xs text-[#705C50]">
                  L’abattement remplace la déduction des charges et des amortissements.
                </td></tr>}
              </tbody>
              <tfoot className="bg-[#FBF7F1]">
                {([["Base imposable", reel ? r.baseImposableReel : r.baseBIC], ["Impôt annuel", impot],
                  ["Cash-flow mensuel", cashflow], ["Cash-flow annuel", cashflow * 12]] as const).map(([nom, montant]) => (
                  <tr key={nom} className="border-t border-[#4E1F12]/10">
                    <th scope="row" className="text-left font-semibold pl-3 sm:pl-4 py-2">{nom}</th>
                    <td className="text-right font-bold px-3 sm:px-4 whitespace-nowrap">{euro(montant)}</td>
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        );
      })}
    </div>
  );
}

interface Props {
  r: Resultats;
  saison?: { taux: Occupation; resultats: Record<keyof Occupation, Resultats | null> };
  reglages: Reglages;
  choix: Regime;
  choisir: (regime: Regime) => void;
  retour: () => void;
  children: ReactNode;
}

export default function AnalyseRentabilite({ r, saison, reglages, choix, choisir, retour, children }: Props) {
  const { meilleur, economie } = comparerRegimes(r);
  const abattement = saison ? 30 : 50;
  return (
    <>
      <div className="flex flex-wrap-reverse items-center gap-3 justify-between text-[#4E1F12]">
        <div>
          <h1 className="text-2xl md:text-3xl tracking-tight font-bold">Analyse de rentabilité</h1>
          <p className="mt-1 text-sm text-[#705C50]">Année 1 · {noms[choix]}{saison && " · Occupation moyenne de " + saison.taux.moyen + " %"}</p>
        </div>
        <button type="button" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]" onClick={retour}>
          ← Modifier les montants
        </button>
      </div>
      <ReglagesAnalyse {...reglages} saisonnier={!!saison} credit={r.montantCredit > 0} />
      <SyntheseMensuelle r={r} regime={choix} />
      <section aria-labelledby="titre-regimes" className="rounded-3xl border border-[#4E1F12]/10 bg-[#FFFCF7] p-4 sm:p-6 text-[#4E1F12]">
        <h2 id="titre-regimes" className="font-semibold tracking-tight text-xl sm:text-2xl">Quel régime fiscal choisir ?</h2>
        <div className="grid md:grid-cols-2 gap-3 my-4">
          {(["reel", "micro"] as const).map(regime => {
            const actif = choix === regime;
            const { impot, cashflow } = indicateurs(r, regime);
            return (
              <button type="button" key={regime} aria-pressed={actif} onClick={() => choisir(regime)}
                aria-label={regime === "reel" ? "Choisir le régime réel simplifié" : "Choisir le Micro-BIC"}
                className={"flex flex-col rounded-2xl p-3 sm:p-5 text-left border-2 transition-colors hover:border-[#C25424] " +
                  (actif ? "bg-[#FFF5ED] border-[#C25424]" : "bg-white border-[#4E1F12]/10")}>
                <span className="flex w-full flex-wrap items-center justify-between gap-1.5">
                  <strong className="text-base sm:text-lg">{noms[regime]}</strong>
                  {meilleur === regime && <span className="text-xs py-1 px-2.5 rounded-full bg-[#E1ECE3] text-[#175639] font-semibold">Meilleur cash-flow</span>}
                </span>
                <span className="block flex-1 text-sm mt-1 text-[#705C50]">{regime === "reel" ? "Déduction des charges réelles et des amortissements." : "Abattement de " + abattement + " % sur vos recettes."}</span>
                <span className="grid w-full grid-cols-2 gap-3 py-3 my-4 tabular-nums border-y border-[#4E1F12]/10">
                  {([["Impôt", impot], ["Cash-flow", cashflow * 12]] as const).map(([label, total]) => (
                    <span key={label} className="text-sm font-semibold">
                      {label}
                      <strong className="block text-[clamp(1.2rem,2.2vw,1.85rem)] leading-tight mt-1 tracking-tight [overflow-wrap:anywhere]">
                        {euro(total / 12)}<span className="ml-1 font-medium text-xs sm:text-sm tracking-normal">/mois</span>
                      </strong>
                      <span className="block mt-1 font-normal text-xs sm:text-sm text-[#705C50]">{euro(total)} /an</span>
                    </span>
                  ))}
                </span>
                <span className={"block w-full text-sm font-semibold text-center rounded-xl py-2.5 " + (actif ? "bg-[#AC451A] text-white" : "bg-[#F5F0E8] text-[#923B18]")}>
                  {actif ? "✓ Régime sélectionné" : regime === "reel" ? "Choisir le réel" : "Choisir le Micro-BIC"}
                </span>
              </button>
            );
          })}
        </div>
        <p role="status" className="rounded-2xl border border-[#1A6246]/30 bg-[#E7F1E9] text-[#175639] text-center text-base sm:text-lg py-4 px-4">
          {economie > 0 && meilleur ? <>Avec le <strong>{meilleur === "reel" ? "régime réel" : "Micro-BIC"}</strong>, vous économiseriez <strong>{euro(economie)} d’impôt</strong> la première année.</>
            : "Les deux régimes donnent le même impôt estimé la première année."}
        </p>
        <details className="mt-3 border-t border-[#4E1F12]/10">
          <summary className="cursor-pointer pt-3 font-semibold text-sm text-[#923B18]">{saison ? "Comparer les trois scénarios d’occupation" : "Voir le détail du calcul fiscal"}</summary>
          {saison ? (["bas", "moyen", "haut"] as const).map(cle => {
            const taux = Number(saison.taux[cle]);
            const scenario = saison.resultats[cle];
            return scenario && <div key={cle} className="mt-5">
              <h3 className="text-sm font-semibold">{taux} % d’occupation · {Math.round(taux * 365 / 100)} nuits · {euro(scenario.loyerAnnuel / 12)}/mois</h3>
              <DetailFiscal r={scenario} abattement={abattement} />
            </div>;
          }) : <DetailFiscal r={r} abattement={abattement} />}
        </details>
        {children && <details className="mt-3 border-t border-[#4E1F12]/10">
          <summary className="cursor-pointer pt-3 text-sm text-[#923B18] font-semibold">{r.montantCredit > 0 ? "Cash-flow pendant et après l’emprunt" : "Évolution du cash-flow"}</summary>
          {children}
        </details>}
      </section>
    </>
  );
}
