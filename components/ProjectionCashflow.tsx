"use client";

import { useState } from "react";
import type { ProjectionYear } from "@/lib/computeResultats";

interface Props {
  reel: ProjectionYear[];
  micro: ProjectionYear[];
  duree: number;
  credit: boolean;
  mobile: boolean;
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(Math.round(n) || 0);

export default function ProjectionCashflow({ reel, micro, duree, credit, mobile }: Props) {
  const [repere, setRepere] = useState<number | null>(null);
  const annee = repere ?? (credit ? duree : 1);
  // L’exercice suivant sert au comparatif, jamais à l’échelle du graphique.
  const series = [
    { nom: "Régime réel", couleur: "#176343", projection: reel.slice(0, duree), apres: reel[duree] },
    { nom: "Micro-BIC", couleur: "#B44B1D", projection: micro.slice(0, duree), apres: micro[duree] },
  ];
  const valeurs = series.flatMap(s => s.projection.map(p => p.cashflowMensuel));
  const min = Math.min(0, ...valeurs);
  const max = Math.max(0, ...valeurs);
  const pasBrut = Math.max(1, (max - min) / 4);
  const base = 10 ** Math.floor(Math.log10(pasBrut));
  const pas = base * ([1, 2, 2.5, 5, 10].find(v => base * v >= pasBrut) ?? 10);
  const bas = Math.floor(min / pas);
  const haut = Math.max(bas + 1, Math.ceil(max / pas));
  const largeur = mobile ? 340 : 940;
  const gauche = mobile ? 55 : 78;
  const droite = largeur - 16;
  const x = (an: number) => gauche + (an - 1) * (droite - gauche) / (duree - 1);
  const y = (v: number) => 16 + 174 * (haut - v / pas) / (haut - bas);
  const annees = [1, duree];
  for (let an = 5; an < duree; an += 5) {
    if (annees.every(t => Math.abs(x(an) - x(t)) >= 29)) annees.push(an);
  }
  const chemin = (projection: ProjectionYear[]) => projection.map(({ year, cashflowMensuel }) =>
    (year === 1 ? "M" : "L") + x(year) + " " + y(cashflowMensuel)
  ).join(" ");
  const cumul = (p: ProjectionYear[]) => p.slice(0, duree).reduce((s, v) => s + v.cashflowAnnuel, 0);
  const cumulReel = cumul(reel);
  const cumulMicro = cumul(micro);
  const ecart = cumulReel - cumulMicro;
  return (
    <figure className="mt-4 text-[#4E1F12] tabular-nums">
      <figcaption className="text-lg font-semibold">
        {credit ? "Cash-flow pendant les " + duree + " ans du prêt" : "Cash-flow mensuel sur " + duree + " ans"}
      </figcaption>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-sm">
        {series.map(s => <span key={s.nom} className="flex items-center gap-2 font-semibold" style={{ color: s.couleur }}>
          <span className="inline-block w-5 border-t-[3px] border-current" />{s.nom}
        </span>)}
        <span className="text-[#705C50]">Après impôt · €/mois</span>
      </div>
      <svg role="img" aria-label={credit ? "Cash-flow mensuel des deux régimes pendant le prêt, jusqu’à l’année " + duree : "Cash-flow mensuel des deux régimes"}
        viewBox={`0 0 ${largeur} 224`} className="block w-full mt-2">
        {Array.from({ length: haut - bas + 1 }, (_, i) => (bas + i) * pas).map(t => (
          <g key={t}>
            <line x1={gauche} x2={droite} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#9C9288" : "#DAD6CF"} strokeDasharray={t === 0 ? "4 3" : undefined} />
            <text x={gauche - 8} y={y(t) + 4} textAnchor="end" fill="#705C50" fontSize={mobile ? 11 : 13}>{t.toLocaleString("fr-FR")}</text>
          </g>
        ))}
        <line x1={x(annee)} x2={x(annee)} y1={10} y2={198} stroke="#4E1F12" opacity={0.45} />
        {series.map(({ nom, couleur, projection }) => (
          <g key={nom}>
            <path d={chemin(projection)} fill="none" stroke={couleur} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(annee)} cy={y(projection[annee - 1].cashflowMensuel)} r={5} stroke="white" strokeWidth={2} fill={couleur} />
          </g>
        ))}
        <text x="0" y={216} fontSize={mobile ? 11 : 13} fill="#705C50">Année</text>
        {annees.map(an => <text key={an} x={x(an)} y={216} textAnchor="middle" fill="#705C50" fontSize={mobile ? 12 : 13}>{an}</text>)}
      </svg>
      <input type="range" min={1} max={duree} value={annee} aria-label="Année de projection"
        aria-valuetext={"Année " + annee} onChange={e => setRepere(Number(e.target.value))}
        style={{ marginLeft: `calc(${gauche / largeur * 100}% - 8px)`, width: `calc(${(droite - gauche) / largeur * 100}% + 16px)` }}
        className="block h-6 cursor-pointer accent-[#AC451A]" />
      <div aria-live="polite" className="mt-3 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#F5F0E8]">
        <h3 className="font-semibold">Année {annee}{credit && annee === duree && " · Dernière année du prêt"}</h3>
        <div className="grid grid-cols-2 gap-x-4 sm:gap-x-10">
          {series.map(s => <div key={s.nom} style={{ color: s.couleur }}>
            <span className="text-sm">{s.nom}</span>
            <strong className="block text-lg sm:text-xl">{euro(s.projection[annee - 1].cashflowMensuel)}<span className="text-xs"> /mois</span></strong>
          </div>)}
        </div>
      </div>
      <p className="mt-3 text-sm text-[#705C50]">
        Sur les {duree} premières années, le cash-flow cumulé atteint <strong>{euro(cumulReel)}</strong> au réel et <strong>{euro(cumulMicro)}</strong> au Micro-BIC.
        {Math.round(Math.abs(ecart)) > 0 && <> Le {ecart > 0 ? "réel" : "Micro-BIC"} dégage <strong>{euro(Math.abs(ecart))} de plus</strong> sur cette période.</>}
      </p>
      {credit && (
        <section className="mt-5 rounded-2xl bg-[#E7F1E9] text-[#175639] border border-[#1A6246]/20 p-4 sm:p-5">
          <h3 className="font-semibold text-lg sm:text-xl">Après remboursement du prêt</h3>
          <p className="text-sm mt-1">
            Dès l’année {duree + 1}, vous ne payez plus les {euro((reel[duree - 1].creditAnnuel + reel[duree - 1].assuranceEmprunteur) / 12)} par mois
            du prêt et de son assurance. Voici ce qui vous reste après impôt.
          </p>
          <div className="grid md:grid-cols-2 gap-3 mt-4">
            {series.map(({ nom, projection, apres }) => {
              const avant = projection[duree - 1].cashflowMensuel;
              const gain = apres.cashflowMensuel - avant;
              return (
                <div key={nom} className="p-3 sm:p-4 rounded-xl bg-white">
                  <div className="flex flex-wrap gap-1 items-baseline justify-between">
                    <strong>{nom}</strong>
                    <span className="font-semibold text-sm">{gain > 0 ? "+" : ""}{euro(gain)} /mois</span>
                  </div>
                  <div className="flex justify-between items-center gap-1 mt-2">
                    <div className="text-[#705C50]">
                      <span className="text-xs">Année {duree}</span>
                      <div className="font-medium text-lg">{euro(avant)}</div>
                    </div>
                    <span aria-hidden="true" className="text-2xl">→</span>
                    <div className="text-right">
                      <span className="text-xs">Année {duree + 1}</span>
                      <div className="font-bold text-xl sm:text-2xl">{euro(apres.cashflowMensuel)}<span className="text-xs font-medium"> /mois</span></div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <p className="mt-1 text-xs text-[#705C50]">Projection à loyer et charges constants.</p>
    </figure>
  );
}
