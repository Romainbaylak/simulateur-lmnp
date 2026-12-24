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
  const horizon = reel.length;
  const annee = repere ?? (credit ? duree + 1 : 1);
  const series = [
    { nom: "Régime réel", couleur: "#176343", projection: reel },
    { nom: "Micro-BIC", couleur: "#B44B1D", projection: micro },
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
  const x = (an: number) => gauche + (an - 1) * (droite - gauche) / (horizon - 1);
  const y = (v: number) => 38 + 152 * (haut - v / pas) / (haut - bas);
  const fin = x(duree + 0.5);
  const annees = [1, horizon];
  if (credit) annees.push(duree);
  for (let an = 5; an < horizon; an += 5) {
    if (annees.every(t => Math.abs(x(an) - x(t)) >= 29)) annees.push(an);
  }
  // Les mensualités cessent entre les deux exercices. La marche à cette
  // frontière évite de suggérer une disparition progressive du crédit.
  const chemin = (projection: ProjectionYear[]) => projection.map(({ year, cashflowMensuel }) => {
    const point = x(year) + " " + y(cashflowMensuel);
    if (year === 1) return "M" + point;
    if (credit && year === duree + 1) return "H" + fin + "V" + y(cashflowMensuel) + "H" + x(year);
    return "L" + point;
  }).join(" ");
  const cumul = (p: ProjectionYear[]) => p.slice(0, duree).reduce((s, v) => s + v.cashflowAnnuel, 0);
  const cumulReel = cumul(reel);
  const cumulMicro = cumul(micro);
  const ecart = cumulReel - cumulMicro;
  return (
    <figure className="mt-4 text-[#4E1F12] tabular-nums">
      <figcaption className="text-lg font-semibold">
        {credit ? "Cash-flow pendant les " + duree + " ans de prêt et après remboursement" : "Cash-flow mensuel sur " + duree + " ans"}
      </figcaption>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-sm">
        {series.map(s => <span key={s.nom} className="flex items-center gap-2 font-semibold" style={{ color: s.couleur }}>
          <span className="inline-block w-5 border-t-[3px] border-current" />{s.nom}
        </span>)}
        <span className="text-[#705C50]">Après impôt · €/mois</span>
      </div>
      <svg role="img" aria-label={credit ? "Cash-flow mensuel des deux régimes avant et après la fin du prêt en année " + duree : "Cash-flow mensuel des deux régimes"}
        viewBox={`0 0 ${largeur} 224`} className="block w-full mt-2">
        {credit && <g>
          <rect x={fin} y={3} width={largeur - fin} height={198} rx={6} fill="#E1ECE3" />
          <line x1={fin} x2={fin} y1={4} y2={201} stroke="#557568" strokeDasharray="4 4" />
          <text x={(gauche + fin) / 2} y={20} textAnchor="middle" fill="#705C50" fontSize={mobile ? 12 : 14}>Pendant le prêt</text>
          <text x={(fin + largeur) / 2} y={20} textAnchor="middle" fill="#175639" fontWeight="bold" fontSize={mobile ? 12 : 14}>
            {mobile ? "Après" : "Après le prêt"}
          </text>
        </g>}
        {Array.from({ length: haut - bas + 1 }, (_, i) => (bas + i) * pas).map(t => (
          <g key={t}>
            <line x1={gauche} x2={droite} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#9C9288" : "#DAD6CF"} strokeDasharray={t === 0 ? "4 3" : undefined} />
            <text x={gauche - 8} y={y(t) + 4} textAnchor="end" fill="#705C50" fontSize={mobile ? 11 : 13}>{t.toLocaleString("fr-FR")}</text>
          </g>
        ))}
        <line x1={x(annee)} x2={x(annee)} y1={30} y2={200} stroke="#4E1F12" opacity={0.45} />
        {series.map(({ nom, couleur, projection }) => (
          <g key={nom}>
            <path d={chemin(projection)} fill="none" stroke={couleur} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(annee)} cy={y(projection[annee - 1].cashflowMensuel)} r={5} stroke="white" strokeWidth={2} fill={couleur} />
          </g>
        ))}
        <text x="0" y={216} fontSize={mobile ? 11 : 13} fill="#705C50">Année</text>
        {annees.map(an => <text key={an} x={x(an)} y={216} textAnchor="middle" fill="#705C50" fontSize={mobile ? 12 : 13}>{an}</text>)}
      </svg>
      <input type="range" min={1} max={horizon} value={annee} aria-label="Année de projection"
        aria-valuetext={"Année " + annee} onChange={e => setRepere(Number(e.target.value))}
        style={{ marginLeft: `calc(${gauche / largeur * 100}% - 8px)`, width: `calc(${(droite - gauche) / largeur * 100}% + 16px)` }}
        className="block h-6 cursor-pointer accent-[#AC451A]" />
      <div aria-live="polite" className={"mt-3 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 " +
        (credit && annee > duree ? "bg-[#E1ECE3]" : "bg-[#F5F0E8]")}>
        <h3 className="font-semibold">Année {annee}{credit && (annee > duree ? " · Après remboursement du prêt" : " · Prêt en cours")}</h3>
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
      <p className="mt-1 text-xs text-[#705C50]">Projection à loyer et charges constants.</p>
    </figure>
  );
}
