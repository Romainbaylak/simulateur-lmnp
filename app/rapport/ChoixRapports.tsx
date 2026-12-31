"use client";

import ChampNombre from "@/components/ChampNombre";
import Link from "next/link";
import { useState } from "react";
import DialogueRapport from "@/components/DialogueRapport";
import type { BienInfo } from "@/components/PopupBienInfo";

export type RapportDetaille = "resume-pdf" | "synthese-pdf" | "banque-pdf";

type Projet = { saison: boolean; reel: boolean; credit: boolean; composants: boolean };
type Props = Projet & {
  bien: BienInfo;
  modifier: (bien: BienInfo) => void;
  prix: number;
  apercu: string;
  ouvrir: () => void;
  acces: boolean;
  demander: (rapport: RapportDetaille) => void;
  debloquer: () => void;
};

const types = { ap: "Appartement", ma: "Maison", im: "Immeuble" };
const icones = {
  crayon: "m15 5 4 4M4 20l4-1L21 6a2.8 2.8 0 0 0-4-4L4 15z",
  ouvrir: "M13 4h7v7m0-7L10 14m0-9H4v15h15v-6",
  detail: "m6 9 6 6 6-6",
  cadenas: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  "resume-pdf": "M5 3h10l4 4v14H5zM14 3v5h5M9 10h1m-1 4h6m-6 3h6",
  "synthese-pdf": "M3 3v18h18M7 17v-4m6 4V9m6 8V5",
  "banque-pdf": "M2 8l10-5 10 5H2Zm3 3v6m4.7-6v6m4.6-6v6m4.7-6v6M3 20h18",
};

function Icone({ nom, taille = 18 }: { nom: keyof typeof icones; taille?: number }) {
  return <svg aria-hidden="true" width={taille} height={taille} className="shrink-0" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={icones[nom]} /></svg>;
}

function rapports({ saison, reel, credit, composants }: Projet): { id: RapportDetaille; nom: string; but: string; points: string[] }[] {
  return [
    { id: "resume-pdf", nom: "Synthèse",
      but: "Comparer les deux régimes fiscaux et repérer celui qui vous laisse le plus chaque mois.",
      points: [
        "Budget, charges et impôt de la première année",
        "Cash-flow au réel et au Micro-BIC",
        saison ? "Trois hypothèses d’occupation" : "Évolution de la trésorerie",
        credit ? "Fin du prêt et scénarios de revente" : "Scénarios de revente",
      ] },
    { id: "synthese-pdf", nom: "Rapport complet",
      but: "Suivre la rentabilité année par année et estimer ce qu’il vous reste à la revente.",
      points: [
        "Projection annuelle des revenus et dépenses",
        reel ? (composants ? "Amortissement par composant" : "Plan d’amortissement") : "Calcul de l’impôt au Micro-BIC",
        saison ? "Trois taux d’occupation pour chaque régime" : "Vacance locative et hausse des charges",
        "Revente à 5, 15 et 30 ans, impôt inclus",
      ] },
    { id: "banque-pdf", nom: "Dossier bancaire",
      but: credit ? "Montrer à la banque quelle part du prêt les loyers permettent de rembourser."
        : "Présenter le budget de votre achat et les revenus du bien à votre banque.",
      points: [
        "Coût du projet et sources de financement",
        "Revenus disponibles après charges",
        ...(credit ? ["Capacité de remboursement et capital restant dû"] : []),
        saison ? "Occupation basse et moyenne" : "Résistance aux imprévus",
      ] },
  ];
}

const champ = "block w-full mt-1.5 px-3 py-2.5 rounded-xl border border-[#4E1F12]/20 bg-white text-base font-normal focus:outline-none focus:ring-2 focus:ring-[#C95B2A]";

function Fiche({ bien, modifier, fermer }: Pick<Props, "bien" | "modifier"> & { fermer: () => void }) {
  const [saisie, saisir] = useState(bien);
  return (
    <DialogueRapport titre="Personnaliser les rapports" fermer={fermer} large>
      <form className="space-y-4 text-sm font-semibold"
        onSubmit={e => { e.preventDefault(); modifier({ ...saisie, ville: saisie.ville.trim() }); fermer(); }}>
        <p className="font-normal text-[#705C50]">Ces informations figurent sur vos documents. Les calculs restent ceux du bilan.</p>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-[1.4fr_2fr_1fr_1fr]">
          <label className="col-span-2 sm:col-span-1">Type de bien
            <select className={champ} value={saisie.type} onChange={e => saisir({ ...saisie, type: e.target.value as BienInfo["type"] })}>
              {Object.entries(types).map(([type, nom]) => <option key={type} value={type}>{nom}</option>)}
            </select>
          </label>
          <label className="col-span-2 sm:col-span-1">Ville
            <input className={champ} value={saisie.ville} onChange={e => saisir({ ...saisie, ville: e.target.value })} />
          </label>
          <label>Pièces
            <input className={champ} type="number" inputMode="numeric" min={1} max={20} value={saisie.pieces}
              onChange={e => saisir({ ...saisie, pieces: e.target.value })} />
          </label>
          <label>Surface (m²)
            <ChampNombre className={champ} min={0.01} step="any" value={saisie.surface}
              onValueChange={v => saisir({ ...saisie, surface: v })} />
          </label>
        </div>
        <label className="block">Commentaire <span className="font-normal text-[#705C50]">· uniquement dans la Synthèse détaillée</span>
          <textarea className={champ} rows={2} placeholder="Précisions sur le projet…" value={saisie.description}
            onChange={e => saisir({ ...saisie, description: e.target.value })} />
        </label>
        <div className="flex items-center justify-end gap-5">
          <button type="button" onClick={fermer} className="py-2 hover:underline">Annuler</button>
          <button className="rounded-xl bg-[#B54B1D] text-white px-5 py-3 hover:bg-[#A94319]">Appliquer</button>
        </div>
      </form>
    </DialogueRapport>
  );
}

// Le même document sert de miniature et de version imprimable.
function Apercu({ html }: { html: string }) {
  const miniature = html.replace("</head>", "<style>.no-print{display:none}.page{margin:0 auto;box-shadow:none}body{overflow:hidden}</style></head>");
  return (
    <div aria-hidden="true" className="hidden md:block pointer-events-none absolute right-[7%] top-8 w-[256px] lg:w-[306px] h-[440px] rotate-[6deg]">
      <div className="absolute inset-0 rounded-lg bg-[#E3C5A9] -rotate-[13deg] translate-y-3 shadow-xl" />
      <div className="absolute inset-0 rounded-lg bg-[#F7E5D1] -rotate-[6deg] translate-y-1 shadow-xl" />
      <div className="absolute inset-0 rounded-lg overflow-hidden bg-[#F7F2E9] shadow-2xl">
        <iframe title="Aperçu du rapport gratuit" tabIndex={-1} sandbox="" srcDoc={miniature}
          className="border-0 origin-top-left w-[794px] h-[1124px] scale-[.323] lg:scale-[.386]" />
      </div>
    </div>
  );
}

export default function ChoixRapports(props: Props) {
  const { bien, prix, modifier, saison, reel, apercu, ouvrir, acces, demander, debloquer } = props;
  const [edition, editer] = useState(false);
  const type = bien.type === "ap" && bien.pieces ? "T" + bien.pieces : types[bien.type] + (bien.pieces ? " T" + bien.pieces : "");
  const identite = [bien.ville, type,
    bien.surface && Number(bien.surface).toLocaleString("fr-FR") + " m²", prix.toLocaleString("fr-FR") + " €"].filter(Boolean).join(" · ");

  return (
    <div className="flex-1 w-full max-w-6xl mx-auto px-4 pt-5 md:pt-8 pb-12 text-[#4E1F12] space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap-reverse justify-between items-center gap-3">
        <h1 className="font-bold text-2xl md:text-3xl tracking-tight">Vos rapports PDF</h1>
        <Link href="/?open=1&etape=bilan" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]">← Retour au bilan</Link>
      </div>
      {edition && <Fiche bien={bien} modifier={modifier} fermer={() => editer(false)} />}
      <div className="flex flex-wrap gap-3 justify-between items-center rounded-2xl bg-[#FFFCF7] border border-[#4E1F12]/10 px-4 py-3 sm:px-6 sm:py-4">
        <div>
          <p className="font-bold sm:text-lg">{identite}</p>
          <p className="text-sm text-[#705C50] mt-0.5">Location {saison ? "saisonnière" : "longue durée"} · {reel ? "Régime réel simplifié" : "Micro-BIC"}</p>
        </div>
        <button type="button" onClick={() => editer(true)} className="inline-flex items-center gap-2 text-sm font-semibold text-[#A34015] hover:underline py-1.5">
          <Icone nom="crayon" taille={16} /> Personnaliser
        </button>
      </div>
      <section className="relative overflow-hidden rounded-3xl bg-[#4E1F12] text-[#FFFCF7] p-5 sm:p-8">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/facades-bilan.svg')] bg-right-bottom bg-no-repeat bg-[length:58%_auto] md:bg-[length:46%_auto] opacity-[.14] [mask-image:linear-gradient(to_right,transparent_46%,black_85%)]" />
        <Apercu html={apercu} />
        <div className="relative md:w-[53%]">
          <div className="flex items-center gap-3 text-sm text-[#F8DFCB]">
            <span className="rounded-lg bg-[#E7F1E9] px-2.5 py-1 font-bold text-[#175639]">Gratuit</span>
            {saison ? "2 pages" : "1 page"} · Sans inscription
          </div>
          <h2 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight">Votre projet en bref</h2>
          <p className="mt-2 text-[#F8DFCB] max-w-md">{saison ? "Comparez les trois taux d’occupation et retrouvez vos revenus, vos charges et votre cash-flow."
            : "Retrouvez votre budget, vos rendements et ce qui vous reste chaque mois après impôt."}</p>
          <button type="button" onClick={ouvrir} className="mt-5 inline-flex justify-center items-center gap-2 w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#FFFCF7] hover:bg-[#F9E6DA] font-bold text-[#4E1F12]">
            Ouvrir le rapport <Icone nom="ouvrir" />
          </button>
          <p className="mt-2 text-sm text-[#F8DFCB]">Puis choisissez « Enregistrer en PDF ».</p>
        </div>
      </section>

      <section className="pt-2">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Rapports détaillés</h2>
          {!acces && <Link href="/tarifs" className="text-sm font-semibold text-[#A34015] hover:underline">Voir les abonnements →</Link>}
        </div>
        <div className="grid md:grid-cols-3 gap-3 sm:gap-4 items-start">
          {rapports(props).map(({ id, nom, but, points }) =>
            <article key={id} className="rounded-3xl border border-[#4E1F12]/10 bg-[#FFFCF7] p-4 lg:p-6">
              <div className="flex gap-3 items-center">
                <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-[#F9E6DA] text-[#A34015]"><Icone nom={id} taille={22} /></span>
                <h3 className="text-lg lg:text-xl tracking-tight font-bold">{nom}</h3>
              </div>
              <p className="text-[#705C50] text-sm lg:text-base leading-relaxed mt-3 md:min-h-[5.75rem] lg:min-h-[5rem]">{but}</p>
              <details className="group border-t border-[#4E1F12]/10 mt-3">
                <summary className="cursor-pointer pt-3 flex justify-between items-center text-sm font-semibold text-[#923B18] [&::-webkit-details-marker]:hidden">
                  <span>Sommaire<span className="sr-only"> · {nom}</span></span>
                  <span className="group-open:rotate-180"><Icone nom="detail" /></span>
                </summary>
                <ul className="mt-3 pl-4 list-disc marker:text-[#B54B1D] text-sm space-y-2">{points.map(p => <li key={p}>{p}</li>)}</ul>
              </details>
              {acces && <button type="button" onClick={() => demander(id)}
                className="mt-4 rounded-xl w-full bg-[#1A4A35] text-white font-semibold hover:bg-[#103B29] py-3 inline-flex gap-2 justify-center items-center">
                Ouvrir<span className="sr-only"> · {nom}</span><Icone nom="ouvrir" />
              </button>}
            </article>
          )}
        </div>
        {!acces && <button type="button" onClick={debloquer}
          className="mt-5 mx-auto flex justify-center items-center gap-2 w-full max-w-md rounded-2xl bg-[#B54B1D] hover:bg-[#A94319] py-4 px-3 font-bold text-white">
          <Icone nom="cadenas" /> Débloquer les 3 rapports
        </button>}
      </section>
    </div>
  );
}
