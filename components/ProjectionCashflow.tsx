"use client";

import { useEffect, useRef, useState } from "react";
import type { ProjectionYear } from "@/lib/computeResultats";

interface Props {
  reel: ProjectionYear[];
  micro: ProjectionYear[];
  duree: number;
  credit: boolean;
}

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(Math.round(n) || 0);

// Graduations entières, avec de la place au-dessus et au-dessous des courbes.
function echelle(valeurs: number[]) {
  const min = Math.min(...valeurs);
  const max = Math.max(...valeurs);
  const amplitude = Math.max(max - min, Math.abs(max) * 0.1, 20);
  const base = 10 ** Math.floor(Math.log10(amplitude / 4));
  const pas = base * ([1, 2, 2.5, 5, 10].find(v => base * v >= amplitude / 4) ?? 10);
  const bas = Math.floor((min - amplitude * 0.15) / pas);
  const haut = Math.ceil((max + amplitude * 0.15) / pas);
  return Array.from({ length: haut - bas + 1 }, (_, i) => (haut - i) * pas);
}

export default function ProjectionCashflow({ reel, micro, duree, credit }: Props) {
  const cadre = useRef<HTMLDivElement>(null);
  const [espace, setEspace] = useState(0);
  const [repere, setRepere] = useState<number | null>(null);
  useEffect(() => {
    const observateur = new ResizeObserver(([entree]) => setEspace(Math.floor(entree.contentRect.width)));
    observateur.observe(cadre.current!);
    return () => observateur.disconnect();
  }, []);

  // L’exercice suivant sert au comparatif, jamais à l’échelle du graphique.
  const series = [
    { nom: "Régime réel", couleur: "#176343", projection: reel.slice(0, duree), apres: reel[duree] },
    { nom: "Micro-BIC", couleur: "#B44B1D", projection: micro.slice(0, duree), apres: micro[duree] },
  ];
  const valeurs = series.flatMap(s => s.projection.map(p => p.cashflowMensuel));
  const niveaux = echelle(valeurs);
  const mobile = espace < 600;
  const police = mobile ? (espace < 360 && duree > 20 ? 11 : 12) : 14;
  // Réserver la place des chiffres, du signe et des espaces fines avant l’euro.
  const largeurTexte = (montants: number[]) => Math.ceil(police * Math.max(...montants.map(v =>
    euro(v).replace(/\s/g, "").length * 0.56 + 0.35)));
  const largeurPrix = largeurTexte(valeurs) + 5;
  const gauche = largeurTexte(niveaux) + 11;
  const marge = largeurPrix / 2;
  // Garder les montants lisibles sur un petit écran, même pour un crédit de 30 ans.
  const largeur = Math.ceil(Math.max(espace, gauche + (duree - 1) * largeurPrix / 5 + marge));
  const droite = largeur - marge;
  const haut = 16;
  const bas = mobile ? 240 : 262;
  const x = (an: number) => gauche + (an - 1) * (droite - gauche) / (duree - 1);
  const y = (v: number) => haut + (bas - haut) * (niveaux[0] - v) / (niveaux[0] - niveaux[niveaux.length - 1]);
  const annees = reel.slice(0, duree).map(p => p.year);
  const chaqueAnnee = x(2) - x(1) >= 27;
  const actif = repere ?? 1;
  const centre = (an: number) => Math.max(gauche + marge, x(an));
  const jalons = annees.filter(an => an === repere ||
    (an % 5 === 0 && (!repere || Math.abs(centre(an) - centre(repere)) >= largeurPrix - 0.01)));
  const description = series.map(s => s.nom + " " + euro(s.projection[actif - 1].cashflowMensuel)).join(", ");
  const dernierProche = duree % 5 !== 0 && x(duree) - x(duree - duree % 5) < 22;
  const chemin = (projection: ProjectionYear[]) => projection.map(({ year, cashflowMensuel }) =>
    (year === 1 ? "M" : "L") + x(year) + " " + y(cashflowMensuel)
  ).join(" ");

  return (
    <figure className="mt-4 text-[#4E1F12] tabular-nums">
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {series.map(s => <span key={s.nom} className="flex items-center gap-2 font-semibold" style={{ color: s.couleur }}>
          <span className="inline-block w-5 border-t-[3px] border-current" />{s.nom}
        </span>)}
        <span className="text-[#705C50]">Après impôt · €/mois</span>
      </figcaption>
      <div ref={cadre} className="mt-3 overflow-x-auto">
        <div className="relative" style={{ width: largeur }}>
          <svg role="img" aria-label={`Cash-flow mensuel après impôt des deux régimes sur ${duree} ans`}
            width={largeur} height={bas + 56} className="block" fontSize={police}>
            {niveaux.map(t => (
              <g key={t}>
                <line x1={gauche} x2={droite} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#9C9288" : "#E4DDD5"} strokeDasharray={t === 0 ? "5 3" : undefined} />
                <text x={gauche - 9} y={y(t) + 4} textAnchor="end" fill="#705C50">{euro(t)}</text>
              </g>
            ))}
            <path d={`M${gauche} ${haut - 5} V${bas} H${droite + 8}`} stroke="#735547" strokeWidth="1.5" fill="none" />
            <text x={(gauche + droite) / 2} y={bas + 49} textAnchor="middle" fontWeight="600" fill="#705C50">Années</text>
            {annees.map(an => {
              const jalon = an % 5 === 0;
              const numero = (chaqueAnnee || an === 1 || jalon || an === duree)
                && (!repere || Math.abs(x(an) - x(repere)) >= 25);
              const decalage = dernierProche ? (an === duree ? 7 : an === duree - duree % 5 ? -7 : 0) : 0;
              return (
                <g key={an}>
                  {jalon && <line x1={x(an)} x2={x(an)} y1={haut} y2={bas} stroke="#D7C8BD" strokeDasharray="3 4" />}
                  <line x1={x(an)} x2={x(an)} y1={bas} y2={bas + (numero ? 7 : 4)} stroke="#735547" />
                  {numero && <text x={x(an) + decalage} y={bas + 25} textAnchor="middle" fill="#4E1F12"
                    fontWeight={jalon || !chaqueAnnee ? 700 : 500} fontSize={police + 1}>{an}</text>}
                </g>
              );
            })}
            {repere && <line x1={x(repere)} x2={x(repere)} y1={haut} y2={bas} stroke="#735547" />}
            {series.map(s => <path key={s.nom} d={chemin(s.projection)} fill="none" stroke={s.couleur}
              strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />)}
            {jalons.map(an => {
              const montants = series.map(s => s.projection[an - 1].cashflowMensuel);
              const premier = montants[0] >= montants[1] ? 0 : 1;
              return series.map(({ nom, couleur }, i) => {
                const cy = y(montants[i]);
                return (
                  <g key={nom + an}>
                    <circle cx={x(an)} cy={cy} r={4.5} stroke="#FFFCF7" strokeWidth={2} fill={couleur} />
                    <text x={centre(an)} y={cy + (i === premier ? -12 : police + 9)} textAnchor="middle"
                      fill={couleur} fontWeight="700" stroke="#FFFCF7" strokeWidth={5} paintOrder="stroke">{euro(montants[i])}</text>
                  </g>
                );
              });
            })}
            {repere && <g>
              <rect x={x(repere) - 14} y={bas + 8} width="28" height="24" rx="6" fill="#4E1F12" />
              <text x={x(repere)} y={bas + 25} textAnchor="middle" fontWeight="700" fill="white">{repere}</text>
            </g>}
          </svg>
          {/* Déplacer le repère sur le graphique au doigt, à la souris ou au clavier. */}
          <input type="range" min={1} max={duree} value={actif} aria-label="Année de projection"
            aria-valuetext={`Année ${actif}, ${description} par mois`}
            onFocus={() => setRepere(actif)} onBlur={() => setRepere(null)}
            onChange={e => setRepere(Number(e.target.value))}
            onKeyDown={e => { if (e.key === "Escape") e.currentTarget.blur(); }}
            className="absolute cursor-crosshair opacity-0"
            style={{ top: largeur > espace ? bas : haut, height: largeur > espace ? 32 : bas - haut + 30,
              left: gauche - 8, width: droite - gauche + 16 }} />
        </div>
      </div>
      {credit && (
        <section className="mt-4 rounded-2xl bg-[#E7F1E9] text-[#175639] border border-[#1A6246]/20 p-4 sm:p-5">
          <h3 className="font-semibold text-lg sm:text-xl">Après remboursement du prêt</h3>
          <p className="text-sm mt-1">
            Dès l’année {duree + 1}, vous ne payez plus les {euro((reel[duree - 1].creditAnnuel + reel[duree - 1].assuranceEmprunteur) / 12)} par mois
            du prêt et de son assurance. Voici ce qui vous reste après impôt.
          </p>
          <div className="grid md:grid-cols-2 gap-3 mt-4">
            {series.map(({ nom, projection, apres }) => {
              const avant = projection[duree - 1].cashflowMensuel;
              return (
                <div key={nom} className="p-3 sm:p-4 rounded-xl bg-white">
                  <strong>{nom}</strong>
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
