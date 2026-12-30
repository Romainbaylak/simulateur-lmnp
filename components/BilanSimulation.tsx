"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import styles from "./BilanSimulation.module.css";
import { indicateurs, type Composant, type Regime } from "@/lib/analyseRentabilite";
import { bilanDansLeTemps } from "@/lib/bilanSimulation";
import { TAUX_PS_LOCATIF, type ProjectionYear, type Resultats, type SimulationForm } from "@/lib/computeResultats";
import type { Occupation } from "@/lib/revenusLocation";

type Bilan = {
  form: SimulationForm;
  r: Resultats;
  regime: Regime;
  tauxFrais: string;
  projection: ProjectionYear[];
  amort: {
    part: number; mode: "ensemble" | "composant"; duree: number; composants: Composant[];
    mobilier: number; travaux: number; notaire: number;
  };
  saison?: { prix: number; taux: Occupation; resultats: Record<keyof Occupation, Resultats | null> };
  retour: () => void;
  rapport: () => void;
  sauvegarder: () => void;
};

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (n: number) => euros.format(Math.round(n) || 0);
const signe = (n: number) => (Math.round(n) > 0 ? "+" : Math.round(n) < 0 ? "−" : "") + euro(Math.abs(Math.round(n)));
const pct = (n: number, precision = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: precision, maximumFractionDigits: 2 }) + " %";
const couleur = (n: number) => Math.round(n) < 0 ? "text-[#A43F1A]" : "text-[#175639]";
const carte = "rounded-3xl bg-[#FFFCF7] border border-[#4E1F12]/10";
const titre = "text-xl font-bold tracking-tight";
const regimes = { reel: "Régime réel simplifié", micro: "Micro-BIC" };

const icones = {
  loyer: "M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
  pret: "M2 8l10-5 10 5H2Zm3 3v6m4.7-6v6m4.6-6v6m4.7-6v6M3 20h18",
  charges: "M21 7H6a2 2 0 0 1 0-4h12v4M4 5v13a2 2 0 0 0 2 2h15V7m0 4h-5a2.5 2.5 0 0 0 0 5h5",
  impot: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3zm4 12 6-6m-6 0h.1m5.9 6h.1",
  amort: "m2 7 10-5 10 5-10 5zm0 5 10 5 10-5M2 17l10 5 10-5",
  calendrier: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h.1m3.9 0h.1m3.9 0h.1",
  fleche: "m6 9 6 6 6-6",
  sauvegarde: "M6 3h12v18l-6-4-6 4z",
  pdf: "M5 3h9l5 5v13H5zM14 3v5h5M9 12h6m-6 4h6",
};

function Icone({ nom }: { nom: keyof typeof icones }) {
  return <svg aria-hidden="true" width="20" height="20" className="shrink-0" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d={icones[nom]} /></svg>;
}

function Budget({ r, regime, saison }: Pick<Bilan, "r" | "regime" | "saison">) {
  const [annuel, afficherAnnuel] = useState(false);
  const { cashflow, rendement, emprunt, charges, impot } = indicateurs(r, regime);
  const periode = annuel ? "an" : "mois";
  const montant = annuel ? cashflow * 12 : cashflow;
  const lignes = ([
    ["loyer", saison ? "Recettes locatives" : r.chargesLocatairesAnnuel ? "Loyers et charges récupérées" : "Loyers", r.recettesAnnuelles],
    ["pret", r.assuranceEmprunteurAnnuel ? "Prêt et assurance" : "Prêt", -emprunt],
    ["charges", "Charges du logement", -charges],
    ["impot", "Impôt sur les loyers", -impot],
  ] as const).filter(([icone]) => icone !== "pret" || r.montantCredit > 0);
  const parPeriode = (valeur: number) => valeur / (annuel ? 1 : 12);
  const ecartArrondi = lignes.reduce((total, [, , montant]) => total + Math.round(parPeriode(montant)), 0) !== Math.round(montant);
  return (
    <section aria-label="Première année" className="grid md:grid-cols-[1fr_1.13fr] gap-3 md:gap-4">
      <div className="relative isolate overflow-hidden rounded-3xl bg-[#4E1F12] text-[#FFFCF7] flex flex-col justify-between p-5 sm:p-7">
        <div aria-hidden="true" className="absolute -z-10 right-0 top-2 h-[64%] w-[47%] bg-[url('/facades-bilan.svg')] bg-right-bottom bg-contain bg-no-repeat opacity-20 sm:opacity-25 [mask-image:linear-gradient(to_right,transparent,black_65%)]" />
        <div aria-live="polite">
          <h2 className="font-semibold text-[#F8DFCB]">Cash-flow · 1ʳᵉ année</h2>
          <div className="flex flex-wrap gap-x-2 items-baseline mt-2">
            <strong className="text-[clamp(2.4rem,5vw,3.8rem)] leading-[1.08] tracking-tighter">{signe(montant)}</strong>
            <span className="text-lg text-[#F8DFCB]">/{periode}</span>
          </div>
          <p className="mt-2 text-sm sm:text-base">
            {Math.round(montant) < 0 ? "C’est ce qui reste à votre charge."
              : Math.round(montant) > 0 ? "C’est ce qui vous reste après impôt." : "Les loyers couvrent vos dépenses."}
          </p>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/20 pt-4">
          {([["Rendement brut", r.rendementBrut], ["Net après impôt", rendement]] as const).map(([label, valeur]) =>
            <div key={label}>
              <dt className="text-sm text-[#F8DFCB]">{label}</dt>
              <dd className="font-bold text-xl sm:text-2xl tracking-tight mt-0.5">{pct(valeur, 2)} <span className="font-normal text-sm text-[#F8DFCB]">/an</span></dd>
            </div>)}
        </dl>
      </div>
      <div className={carte + " px-4 sm:px-7 py-4 sm:py-5 flex flex-col"}>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
          <h2 className={titre + " max-[370px]:text-lg"}>Votre budget</h2>
          <div className="inline-flex p-1 bg-[#F3ECE3] rounded-xl text-sm" role="group" aria-label="Période du budget">
            {["Mois", "Année"].map((nom, i) => <button key={nom} type="button" aria-pressed={annuel === !!i}
              onClick={() => afficherAnnuel(!!i)} className={"px-2 sm:px-3 py-1.5 rounded-lg font-semibold " +
                (annuel === !!i ? "bg-white text-[#A34015] shadow-sm" : "text-[#705C50] hover:text-[#4E1F12]")}>{nom}</button>)}
          </div>
        </div>
        <dl className="flex-1 grid divide-y divide-[#4E1F12]/10">
          {lignes.map(([icone, nom, valeur]) => (
            <div key={nom} className="flex items-center justify-between gap-2 py-2.5">
              <dt className="flex items-center gap-2 sm:gap-3 text-sm sm:text-base">
                <span className={icone === "loyer" ? "text-[#175639]" : "text-[#946348]"}><Icone nom={icone} /></span>{nom}
              </dt>
              <dd className={"font-bold text-base sm:text-lg " + (icone === "loyer" ? "text-[#175639]" : "")}>{signe(parPeriode(valeur))}</dd>
            </div>
          ))}
        </dl>
        {ecartArrondi && <p className="text-right text-xs text-[#705C50]">Montants arrondis à l’euro.</p>}
      </div>
    </section>
  );
}

type Periode = ReturnType<typeof bilanDansLeTemps>;

function Evolution({ temps, charges }: { temps: Periode; charges: number }) {
  const { annees, apres } = temps;
  const duree = annees.length;
  const [annee, choisir] = useState(duree);
  const an = annees[annee - 1];
  const pas = duree >= 12 ? 5 : 3;
  const jalons = annees.filter(({ year }) => year === 1 || year === duree ||
    (year % pas === 0 && duree - year >= Math.ceil((duree - 1) / 10)));
  const position = (year: number) => (year - 1) / Math.max(1, duree - 1) * 100 + "%";
  const donnees = [
    ["Cash-flow mensuel", signe(an.cashflowMensuel), couleur(an.cashflowMensuel)],
    ["Cash-flow cumulé", signe(an.cumul), ""],
    apres ? ["Capital remboursé", euro(an.capitalRembourseCumul), ""]
      : ["Impôt annuel", euro(an.impot), ""],
  ];
  return (
    <section className={carte + " p-4 sm:p-6"}>
      <div className="flex items-baseline flex-wrap justify-between gap-1">
        <h2 className={titre + " max-[370px]:text-lg"}>Votre cash-flow dans le temps</h2>
        <span className="text-sm text-[#705C50]">À loyers et charges constants</span>
      </div>
      <div className={"mt-4 grid gap-5 lg:gap-9 " + (apres ? "md:grid-cols-[1.9fr_1fr]" : "")}>
        <div className="min-w-0 flex flex-col justify-center">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <label htmlFor="annee-bilan" className="font-semibold max-[370px]:text-sm">{apres ? "Pendant le prêt" : "Achat comptant"} · {duree} ans</label>
            <output htmlFor="annee-bilan" className="text-sm px-2 sm:px-3 py-1 font-bold bg-[#F9E6DA] text-[#913913] rounded-lg">Année {annee}</output>
          </div>
          <input id="annee-bilan" aria-label="Année de la simulation" className={styles.annees}
            style={{ "--position": position(annee) } as CSSProperties}
            type="range" min="1" max={duree} value={annee} onChange={e => choisir(Number(e.target.value))}
            aria-valuetext={"Année " + annee} />
          <div className="relative mx-3 h-6 -mt-1 text-sm text-[#705C50]">
            {jalons.map(({ year }) => (
              <button key={year} type="button" aria-label={"Voir l’année " + year} aria-pressed={year === annee} onClick={() => choisir(year)}
                style={{ left: position(year) }}
                className={"absolute -translate-x-1/2 w-6 sm:w-8 h-6 hover:underline " + (annee === year ? "font-bold text-[#A43F1A]" : "")}>{year}</button>
            ))}
          </div>
          <dl className="mt-3 grid gap-2 sm:grid-cols-3 sm:gap-3" aria-live="polite">
            {donnees.map(([label, montant, teinte]) => (
              <div key={label} className="flex items-center justify-between gap-2 sm:block">
                <dt className="text-sm text-[#705C50]">{label}</dt>
                <dd className={"font-bold text-lg lg:text-2xl tracking-tight sm:mt-1 " + teinte}>{montant}</dd>
              </div>
            ))}
          </dl>
        </div>
        {apres && <div className={"flex flex-col justify-center rounded-2xl p-4 lg:px-6 " +
          (apres.cashflowMensuel >= 0 ? "bg-[#E7F1E9] text-[#175639]" : "bg-[#F9E6DA] text-[#863114]")}>
          <h3 className="font-semibold">Après le prêt · Année {apres.year}</h3>
          <div className="mt-2">
            <strong className="font-bold text-3xl lg:text-4xl tracking-tight">{signe(apres.cashflowMensuel)}</strong> /mois
          </div>
          <p className="mt-2 text-sm">Le prêt est soldé. Il reste {euro(charges / 12)} de charges et {euro(apres.impot / 12)} d’impôt par mois.</p>
        </div>}
      </div>
    </section>
  );
}

function Rubrique({ nom, icone, resume, children }: {
  nom: string; icone: keyof typeof icones; resume: string; children: ReactNode;
}) {
  return (
    <details className="group">
      <summary className="cursor-pointer select-none flex items-center gap-3 px-4 sm:px-6 py-4 hover:bg-[#F8F3EC] [&::-webkit-details-marker]:hidden">
        <span className="text-[#A94319]"><Icone nom={icone} /></span>
        <span className="flex-1 flex flex-col gap-1 sm:flex-row sm:justify-between sm:items-baseline">
          <strong className="font-semibold">{nom}</strong>
          <span className="text-sm text-[#705C50]">{resume}</span>
        </span>
        <span className="text-[#946348] group-open:rotate-180"><Icone nom="fleche" /></span>
      </summary>
      <div className="px-4 sm:px-6 pb-5 pt-1">{children}</div>
    </details>
  );
}

type Ligne = [string, string, boolean?] | false;

function Lignes({ lignes }: { lignes: Ligne[] }) {
  return <dl className="text-sm">
    {lignes.map(ligne => ligne && (
      <div key={ligne[0]} className={"flex justify-between items-baseline gap-x-3 flex-wrap py-2 " +
        (ligne[2] ? "border-t border-[#4E1F12]/15 font-bold" : "text-[#705C50]")}>
        <dt>{ligne[0]}</dt>
        <dd className="ml-auto text-[#4E1F12] font-semibold">{ligne[1]}</dd>
      </div>))}
  </dl>;
}

function Amortissement({ form, r, amort, an }: Pick<Bilan, "form" | "r" | "amort"> & { an: ProjectionYear }) {
  const bati = Number(form.prix) * amort.part / 100;
  const elements: [string, number, number, number][] = [
    ...(amort.mode === "ensemble"
      ? [["Bâtiment", bati, amort.duree, r.amortBien] as [string, number, number, number]]
      : amort.composants.map<[string, number, number, number]>(c =>
        [c.label + " · " + pct(c.pct), bati * c.pct / 100, c.duree, bati * c.pct / 100 / c.duree])),
    ["Mobilier", Number(form.mobilier), amort.mobilier, r.amortMobilier],
    ["Travaux", Number(form.travaux), amort.travaux, r.amortTravaux],
    ["Frais de notaire", Number(form.notaire), amort.notaire, r.amortNotaire],
  ];
  return (
    <Rubrique nom="Amortissement" icone="amort" resume={euro(an.amortImpute) + " déduits la 1ʳᵉ année"}>
      <p className="text-sm text-[#705C50] mb-3">
        Le bâtiment représente {pct(amort.part)} du prix, soit <strong>{euro(bati)}</strong> hors terrain.
        L’amortissement réduit le bénéfice imposable sans dépense supplémentaire.
      </p>
      <Lignes lignes={[
        ...elements.filter(([, valeur]) => valeur > 0).map<Ligne>(([nom, valeur, duree, dotation]) =>
          [nom + " · " + euro(valeur) + " sur " + duree + " ans", euro(dotation) + "/an"]),
        ["Amortissement prévu la 1ʳᵉ année", euro(an.amortDotation), true],
        ["Déduit du bénéfice", euro(an.amortImpute)],
        ["Reporté sur les années suivantes", euro(an.reportSortant)],
      ]} />
    </Rubrique>
  );
}

function Scenarios({ saison, regime }: { saison: NonNullable<Bilan["saison"]>; regime: Regime }) {
  return (
    <Rubrique nom="Scénarios d’occupation" icone="calendrier" resume={euro(saison.prix) + " par nuit"}>
      <div className="grid gap-3 md:grid-cols-3">
        {(["bas", "moyen", "haut"] as const).map(niveau => {
          const r = saison.resultats[niveau];
          if (!r) return null;
          const { impot, cashflow, rendement, charges } = indicateurs(r, regime);
          return <div key={niveau} className={"rounded-xl p-3 " + (niveau === "moyen" ? "bg-[#E7F1E9]" : "bg-[#F5F0E8]")}>
            <h3 className="font-bold mb-1">{pct(Number(saison.taux[niveau]))} d’occupation{niveau === "moyen" && " · retenu"}</h3>
            <Lignes lignes={[
              ["Recettes annuelles", euro(r.recettesAnnuelles)],
              ["Charges annuelles", euro(charges)],
              ["Base imposable", euro(regime === "reel" ? r.baseImposableReel : r.baseBIC)],
              ["Impôt annuel", euro(impot)],
              ["Rendement net", pct(rendement, 2)],
              ["Cash-flow mensuel", signe(cashflow), true],
            ]} />
          </div>;
        })}
      </div>
    </Rubrique>
  );
}

function Details({ bilan, temps }: { bilan: Bilan; temps: Periode }) {
  const { form, r, regime, amort, tauxFrais, saison } = bilan;
  const an = temps.annees[0];
  const reel = regime === "reel";
  const credit = r.montantCredit > 0;
  const pno = Number(form.assurancePNO);
  const gestion = Number(form.gestionLocativePct);
  const mensualite = r.mensualite + r.assuranceEmprunteurAnnuel / 12;
  return (
    <section>
      <h2 className={titre + " mb-3"}>Le détail de votre projet</h2>
      <div className={carte + " overflow-hidden divide-y divide-[#4E1F12]/10"}>
        {saison && <Scenarios saison={saison} regime={regime} />}
        <Rubrique nom="Achat et financement" icone="loyer" resume={euro(r.investTotal) + " investis, frais inclus"}>
          <div className={credit ? "grid md:grid-cols-2 gap-3 md:gap-10" : ""}>
            <Lignes lignes={[
              ["Prix d’achat", euro(Number(form.prix))],
              ["Frais de notaire · " + tauxFrais, euro(Number(form.notaire))],
              Number(form.travaux) > 0 && ["Travaux", euro(Number(form.travaux))],
              Number(form.mobilier) > 0 && ["Mobilier", euro(Number(form.mobilier))],
              ["Coût du projet", euro(r.investTotal), true],
              ["Apport utilisé", euro(r.investTotal - r.montantCredit)],
              credit && ["Montant emprunté", euro(r.montantCredit)],
              [saison ? "Recettes mensuelles moyennes" : "Loyer mensuel hors charges", euro(r.loyerAnnuel / 12)],
              r.chargesLocatairesAnnuel > 0 && ["Charges récupérées par mois", euro(r.chargesLocatairesAnnuel / 12)],
            ]} />
            {credit && <Lignes lignes={[
              ["Taux d’intérêt sur " + form.duree + " ans", pct(Number(form.taux))],
              ["Mensualité hors assurance", euro(r.mensualite)],
              ["Assurance · " + pct(Number(form.assuranceEmprunteur)) + " du capital par an", euro(r.assuranceEmprunteurAnnuel / 12) + "/mois"],
              ["Mensualité assurance comprise", euro(mensualite), true],
              ["Coût du crédit (intérêts et assurance)", euro(temps.fraisFinanciers)],
              ["Total remboursé, capital inclus", euro(r.montantCredit + temps.fraisFinanciers)],
            ]} />}
          </div>
        </Rubrique>
        <Rubrique nom="Charges du logement" icone="charges" resume={euro(r.chargesAnnuelles) + " par an"}>
          <Lignes lignes={[
            ["Taxe foncière", euro(Number(form.taxeFonciere))],
            ["Copropriété", euro(Number(form.chargesCopro))],
            ["Assurance PNO / GLI · " + pct(pno) + " des loyers", euro(r.loyerAnnuel * pno / 100)],
            gestion > 0 && ["Gestion locative · " + pct(gestion) + " des loyers", euro(r.loyerAnnuel * gestion / 100)],
            Number(form.entretienCourant) > 0 && ["Entretien courant", euro(Number(form.entretienCourant))],
            ["Comptabilité", euro(Number(form.comptabilite))],
            ["Total annuel", euro(r.chargesAnnuelles), true],
          ]} />
        </Rubrique>
        <Rubrique nom="Fiscalité" icone="impot" resume={euro(an.impot) + " d’impôt la 1ʳᵉ année"}>
          <Lignes lignes={[
            ["Recettes annuelles", euro(an.recettes)],
            reel && ["Charges du logement", signe(-r.chargesAnnuelles)],
            reel && credit && ["Intérêts du prêt", signe(-an.interets)],
            reel && credit && ["Assurance emprunteur", signe(-an.assuranceEmprunteur)],
            reel && ["Total des charges déductibles", euro(an.chargesDeductibles), true],
            reel && ["Résultat avant amortissement", euro(an.resultatAvantAmort)],
            reel && ["Amortissement déduit", signe(-an.amortImpute)],
            !reel && ["Abattement forfaitaire · " + (saison ? "30 %" : "50 %"), signe(an.baseImposable - an.recettes)],
            ["Bénéfice imposable", euro(an.baseImposable), true],
            ["Tranche marginale d’imposition", pct(form.tmi)],
            ["Prélèvements sociaux", pct(TAUX_PS_LOCATIF * 100)],
            ["Impôt et prélèvements sociaux", euro(an.impot), true],
          ]} />
        </Rubrique>
        {reel && <Amortissement form={form} r={r} amort={amort} an={an} />}
      </div>
    </section>
  );
}

export default function BilanSimulation(bilan: Bilan) {
  const { form, r, projection, regime, saison, sauvegarder, rapport, retour } = bilan;
  const temps = bilanDansLeTemps(projection, form.duree, r.montantCredit > 0);
  const bien = [form.villeLabel || (form.type === "ma" ? "Maison" : "Appartement"),
    Number(form.surface) > 0 && Number(form.surface).toLocaleString("fr-FR") + " m²",
    euro(Number(form.prix))].filter(Boolean).join(" · ");
  return (
    <div className="space-y-4 sm:space-y-5 text-[#4E1F12] tabular-nums [overflow-wrap:anywhere]">
      <div className="flex flex-wrap-reverse gap-3 justify-between items-center">
        <div>
          <h1 className="font-bold text-2xl md:text-3xl tracking-tight">Bilan de votre simulation</h1>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong>{bien}</strong>
            <span className="text-sm text-[#705C50]">
              {saison ? "Location saisonnière · " + pct(Number(saison.taux.moyen)) + " d’occupation" : "Location longue durée"} · {regimes[regime]}
            </span>
          </p>
        </div>
        <button type="button" className="rounded-xl border border-[#A94319] bg-[#FFF6EF] px-4 py-2 text-sm font-semibold text-[#923B18] hover:bg-[#FAE6D8]" onClick={retour}>
          ← Retour à l’analyse
        </button>
      </div>
      <Budget r={r} regime={regime} saison={saison} />
      <Evolution key={form.duree} temps={temps} charges={r.chargesAnnuelles} />
      <Details bilan={bilan} temps={temps} />
      <div className="grid sm:flex gap-3 justify-center pt-1">
        <button type="button" onClick={rapport} className="flex gap-2 justify-center items-center rounded-2xl px-4 sm:px-6 py-4 max-[370px]:text-sm font-bold text-white bg-[#1A4A35] hover:bg-[#103B29]">
          <Icone nom="pdf" /> Générer le compte rendu PDF
        </button>
        <button type="button" onClick={sauvegarder} className="flex gap-2 justify-center items-center rounded-2xl px-6 py-4 font-semibold border border-[#4E1F12]/25 hover:bg-[#EDE7DC]">
          <Icone nom="sauvegarde" /> Sauvegarder
        </button>
      </div>
    </div>
  );
}
