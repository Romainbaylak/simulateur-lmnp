"use client";

import type { ReactNode } from "react";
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

function DetailFiscal({ r, abattement }: { r: Resultats; abattement: number }) {
  const lignes = [
    ["Loyers hors charges", r.loyerAnnuel, r.loyerAnnuel],
    ["Charges récupérées", r.chargesLocatairesAnnuel, r.chargesLocatairesAnnuel],
    ["Recettes annuelles", r.recettesAnnuelles, r.recettesAnnuelles],
    ["Emprunt hors assurance", r.creditAnnuel, r.creditAnnuel],
    ["Dont intérêts", r.interetsAnnee1, r.interetsAnnee1],
    ["Assurance emprunteur", r.assuranceEmprunteurAnnuel, r.assuranceEmprunteurAnnuel],
    ["Charges hors emprunt", r.chargesAnnuelles, r.chargesAnnuelles],
    ["Charges déductibles, intérêts et assurance compris", r.chargesDeductibles, null],
    ["Amortissements calculés", r.amortTotal, null],
    ["Abattement de " + abattement + " %", null, r.recettesAnnuelles - r.baseBIC],
    ["Base imposable", r.baseImposableReel, r.baseBIC],
    ["Impôt estimé", r.impotReel, r.impotBIC],
    ["Cash-flow mensuel", r.cashflowReelMensuel, r.cashflowBICMensuel],
    ["Cash-flow annuel", r.cashflowReelMensuel * 12, r.cashflowBICMensuel * 12],
  ] as const;
  return (
    <table className="w-full text-xs sm:text-sm text-right tabular-nums">
      <thead><tr><th className="text-left py-2">Première année</th><th className="w-1/4">Réel</th><th className="w-1/4">Micro-BIC</th></tr></thead>
      <tbody>{lignes.map(([nom, reel, micro]) => (
        <tr key={nom} className="border-t border-[#4E1F12]/10">
          <th scope="row" className="text-left font-normal py-2 pr-1">{nom}</th>
          {[reel, micro].map((n, i) => <td key={i} className="pl-1 font-medium">{n == null ? "—" : euro(n)}</td>)}
        </tr>
      ))}</tbody>
    </table>
  );
}

interface Props {
  r: Resultats;
  saison?: { taux: Occupation; resultats: Record<keyof Occupation, Resultats | null> };
  tmi: number;
  choix: Regime | null;
  choisir: (regime: Regime) => void;
  retour: () => void;
  children: ReactNode;
}

export default function AnalyseRentabilite({ r, saison, tmi, choix, choisir, retour, children }: Props) {
  const { meilleur, economie } = comparerRegimes(r);
  const affiche = choix ?? meilleur ?? "reel";
  const abattement = saison ? 30 : 50;
  return (
    <>
      <div className="flex flex-wrap-reverse items-center gap-3 justify-between text-[#4E1F12]">
        <div>
          <h1 className="text-2xl md:text-3xl tracking-tight font-bold">Analyse de rentabilité</h1>
          <p className="mt-1 text-sm text-[#705C50]">Année 1 · {noms[affiche]}{saison && " · Occupation moyenne de " + saison.taux.moyen + " %"}</p>
        </div>
        <button type="button" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]" onClick={retour}>
          ← Modifier les montants
        </button>
      </div>
      <Indicateurs r={r} regime={affiche} />
      <section aria-labelledby="titre-regimes" className="rounded-3xl border border-[#4E1F12]/10 bg-[#FFFCF7] p-4 sm:p-6 text-[#4E1F12]">
        <h2 id="titre-regimes" className="font-semibold tracking-tight text-xl sm:text-2xl">Quel régime fiscal choisir ?</h2>
        <p className="mt-1.5 text-sm sm:text-base text-[#1A6246]">
          {meilleur ? <>Avec le <strong>{meilleur === "reel" ? "régime réel" : "Micro-BIC"}</strong>, vous économiseriez <strong>{euro(economie)} d’impôt</strong> la première année.</>
            : "Les deux régimes donnent le même impôt estimé la première année."}
        </p>
        <div className="grid md:grid-cols-2 gap-3 my-4">
          {(["reel", "micro"] as const).map(regime => {
            const actif = choix === regime;
            const { impot, cashflow } = indicateurs(r, regime);
            return (
              <button type="button" key={regime} aria-pressed={actif} onClick={() => choisir(regime)}
                aria-label={regime === "reel" ? "Choisir le régime réel simplifié" : "Choisir le Micro-BIC"}
                className={"rounded-2xl p-4 sm:p-5 text-left border-2 transition-colors hover:border-[#C25424] " +
                  (actif ? "bg-[#FFF5ED] border-[#C25424]" : "bg-white border-[#4E1F12]/10")}>
                <span className="flex flex-wrap items-center justify-between gap-1.5">
                  <strong className="text-base sm:text-lg">{noms[regime]}</strong>
                  {meilleur === regime && <span className="text-xs py-1 px-2.5 rounded-full bg-[#E1ECE3] text-[#175639] font-semibold">Recommandé</span>}
                </span>
                <span className="block text-sm mt-1 text-[#705C50]">{regime === "reel" ? "Déduction des charges réelles et des amortissements." : "Abattement de " + abattement + " % sur vos recettes."}</span>
                <span className="flex flex-wrap gap-y-2 gap-x-6 my-4 tabular-nums">
                  <span className="text-xs text-[#705C50]">Impôt annuel<strong className="block text-lg text-[#4E1F12]">{euro(impot)}</strong></span>
                  <span className="text-xs text-[#705C50]">Cash-flow mensuel<strong className="block text-lg text-[#4E1F12]">{euro(cashflow)}</strong></span>
                </span>
                <span className={"block text-sm font-semibold text-center rounded-xl py-2.5 " + (actif ? "bg-[#AC451A] text-white" : "bg-[#F5F0E8] text-[#923B18]")}>
                  {actif ? "✓ Régime choisi" : regime === "reel" ? "Choisir le réel" : "Choisir le Micro-BIC"}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[#705C50]">Estimation sous réserve d’éligibilité. Taux marginal de {tmi} % et prélèvements sociaux de 18,6 %.</p>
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
          <summary className="cursor-pointer pt-3 text-sm text-[#923B18] font-semibold">Comparer l’évolution du cash-flow</summary>
          {children}
        </details>}
      </section>
    </>
  );
}
