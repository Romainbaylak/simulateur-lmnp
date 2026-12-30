"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useUser } from "@clerk/nextjs";
import ProjectionCashflow from "./ProjectionCashflow";
import ModeAmortissement from "./ModeAmortissement";
import { comparerRegimes, composantsParDefaut } from "@/lib/analyseRentabilite";
import AnalyseRentabilite from "./AnalyseRentabilite";
import BilanSimulation from "./BilanSimulation";
import MontantsEstimes from "./MontantsEstimes";
import RevenusLocation from "./RevenusLocation";
import { loyerSaisonnier, occupationValide } from "@/lib/revenusLocation";
import EntreeSimulation from "./EntreeSimulation";
import PopupPaiementUnite from "./PopupPaiementUnite";
import PopupAmortLimite from "./PopupAmortLimite";
import PopupPDFStarter from "./PopupPDFStarter";
import PopupSauvegarder, { type Plan } from "./PopupSauvegarder";
import { usePlan } from "./PlanBadge";
import PopupSimLimite from "./PopupSimLimite";
import PopupProfilInvestisseur from "./PopupProfilInvestisseur";
import PopupDonneesEstimees from "./PopupDonneesEstimees";
import { simulerAmortissement } from "@/lib/equilibreAmortissement";
import { computeResultats, type SimulationForm as FormState, type TMI } from "@/lib/computeResultats";
import { lireBienPartage, tauxNotaire } from "@/lib/bienPartage";
import { fourchetteLoyer, type AnnonceExtraite, type Estimation } from "@/lib/estimations";
import { chargerProfilCompte, lireProfilLocal, type ProfilInvestisseur } from "@/lib/profilInvestisseur";

function formatEuro(n: number, decimals = 0): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency", currency: "EUR",
    maximumFractionDigits: decimals, minimumFractionDigits: decimals,
  }).format(n);
}

function stripLeadingZeros(val: string): string {
  if (!val) return val;
  const n = parseFloat(val);
  if (isNaN(n)) return val;
  return n.toString();
}

const INPUT = "w-full px-3 py-2.5 text-sm rounded-md text-[#1A1612] placeholder-[rgba(26,22,18,0.35)] focus:outline-none focus:ring-1 focus:ring-[#C95B2A]";
const INPUT_STYLE = { background: "#F5F0E8", border: "0.5px solid rgba(26,22,18,0.12)" };
const LABEL = "block text-[11px] font-medium uppercase tracking-[0.14em] text-[#68584D] mb-1.5";
const AUTO_STYLE = { ...INPUT_STYLE, background: "rgba(201,91,42,0.06)" };

export default function Simulateur({ onShowResults }: { onShowResults?: (visible: boolean) => void } = {}) {
  const { isSignedIn, user } = useUser();
  const { plan: currentPlan } = usePlan();
  const isSubscribed = currentPlan === "starter" || currentPlan === "pro";

  // Applique le bonus de simulations dès que l'utilisateur crée son compte
  useEffect(() => {
    if (!isSignedIn) return;
    const pending = typeof window !== "undefined" && localStorage.getItem("lmnp_bonus_pending");
    if (!pending) return;
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("lmnp_sim_day_count", JSON.stringify({ count: 0, date: today }));
    localStorage.setItem("lmnp_account_bonus_used", "1");
    localStorage.removeItem("lmnp_bonus_pending");
  }, [isSignedIn]);
  const [form, setForm] = useState<FormState>({
    type: "ap",
    surface: "",
    villeKey: "",
    villeLabel: "",
    prix: "",
    travaux: "0",
    notaire: "",
    chargesCopro: "",
    mobilier: "",
    apport: "0",
    duree: 20,
    taux: "3.5",
    loyer: "",
    chargesLoyer: "0",
    taxeFonciere: "",
    tmi: 30,
    assurancePNO: "",
    gestionLocativePct: "",
    entretienCourant: "",
    comptabilite: "",
    assuranceEmprunteur: "0.25",
  });
  const [showAutresCharges, setShowAutresCharges] = useState(false);
  const [showLoyerWarning, setShowLoyerWarning] = useState(false);
  const [choixManuel, setChoixManuel] = useState<"micro" | "reel" | null>(null);
  const [etape, setEtape] = useState<"montants" | "analyse" | "amortissement" | "bilan">("montants");

  const [sliderMax, setSliderMax] = useState(10000);
  const [isSaisonnier, setIsSaisonnier] = useState(false);
  const [prixNuitee, setPrixNuitee] = useState("");
  const [tauxOccBas, setTauxOccBas] = useState("20");
  const [tauxOccMoyen, setTauxOccMoyen] = useState("35");
  const [tauxOccHaut, setTauxOccHaut] = useState("45");
  const [amortPct, setAmortPct] = useState(85);
  const [amortMode, setAmortMode] = useState<"ensemble" | "composant" | null>(null);
  const [dureeManuelle, setDureeManuelle] = useState<number | null>(null);
  const [amortDureeMobilier, setAmortDureeMobilier] = useState(10);
  const [amortDureeTravaux, setAmortDureeTravaux] = useState(20);
  const [amortDureeNotaire, setAmortDureeNotaire] = useState(25);
  const [composants, setComposants] = useState(composantsParDefaut);
  const [showResults, setShowResults] = useState(false);

  // ── Import d'annonce ──────────────────────────────────────────────────
  // « url » : le client colle le lien d'une annonce. « formulaire » : saisie
  // manuelle, qui reste accessible à tout moment dans les deux sens.
  const [vueSaisie, setVueSaisie] = useState<"url" | "formulaire">("url");
  const [fiche, setFiche] = useState("");
  const partage = useMemo(() => lireBienPartage(fiche), [fiche]);
  useEffect(() => {
    const ouvrir = () => setFiche(window.location.hash.startsWith("#bien=") ? window.location.hash : "");
    ouvrir();
    window.addEventListener("hashchange", ouvrir);
    return () => window.removeEventListener("hashchange", ouvrir);
  }, []);
  const [annonceUrl, setAnnonceUrl] = useState("");
  const [annonceEnCours, setAnnonceEnCours] = useState(false);
  const [annonceErreur, setAnnonceErreur] = useState<string | null>(null);
  const [annonceContenu, setAnnonceContenu] = useState("");
  const [montrerColler, setMontrerColler] = useState(false);
  const [lots, setLots] = useState<{ annonce: AnnonceExtraite; champs: Record<string, string>; estimations: Estimation[] }[]>([]);
  const [annoncePartielle, setAnnoncePartielle] = useState<AnnonceExtraite | null>(null);
  const [annonceLue, setAnnonceLue] = useState<AnnonceExtraite | null>(null);
  const [estimations, setEstimations] = useState<Estimation[]>([]);
  // Garder les références initiales pour pouvoir les rétablir, même après
  // modification du projet ou restauration du brouillon.
  const estimationsActives = useMemo(() => estimations.filter(e =>
    !(isSaisonnier && e.champ === "loyer") && Number(form[e.champ]) === Number(e.valeur)
  ), [estimations, isSaisonnier, form]);
  const champsEstimes = useMemo(() => new Set<string>(estimationsActives.map(e => e.champ)), [estimationsActives]);
  const [showProfil, setShowProfil] = useState(false);
  const lecture = useRef<AbortController | null>(null);
  const [showEstimees, setShowEstimees] = useState(false);
  // Empêche le recalcul automatique du notaire et des charges d'écraser les
  // montants estimés au moment où le prix arrive de l'annonce.
  const prixVientDeLAnnonce = useRef(false);
  const compterAuPremierCalcul = useRef(false);
  const [showPayPopup, setShowPayPopup] = useState(false);
  const [showSimLimite, setShowSimLimite] = useState(false);
  const [showAmortLimite, setShowAmortLimite] = useState(false);
  const [showPDFStarter, setShowPDFStarter] = useState(false);
  const [pdfWeekCount, setPdfWeekCount] = useState(0);
  const [showSauvegarder, setShowSauvegarder] = useState(false);
  // ── Persistance formulaire dans sessionStorage ────────────────────────────
  const FORM_KEY = "lmnp_form_draft";
  const [brouillonLu, setBrouillonLu] = useState(false);

  useEffect(() => {
    // Attendre le premier rendu avec les données restaurées avant de les sauvegarder.
    setBrouillonLu(true);
    try {
      // ?reset=1 : nouvelle simulation demandée depuis le header
      const params = new URLSearchParams(window.location.search);
      if (params.get("reset") === "1") {
        sessionStorage.removeItem(FORM_KEY);
        const url = new URL(window.location.href);
        url.searchParams.delete("reset");
        window.history.replaceState({}, "", url.toString());
        return;
      }
      const raw = sessionStorage.getItem(FORM_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.form) {
        setForm(d.form);
        prixVientDeLAnnonce.current = !!d.form.prix;
      }
      // Le brouillon reste disponible en mode Manuel, l’accueil s’ouvre sur Annonce.
      if (d.annonceLue) {
        setAnnonceLue(d.annonceLue);
        setEstimations(d.estimations ?? []);
      }
      if (d.isSaisonnier != null) setIsSaisonnier(d.isSaisonnier);
      if (d.prixNuitee != null) setPrixNuitee(d.prixNuitee);
      if (d.tauxOccBas != null) setTauxOccBas(d.tauxOccBas);
      if (d.tauxOccMoyen != null) setTauxOccMoyen(d.tauxOccMoyen);
      if (d.tauxOccHaut != null) setTauxOccHaut(d.tauxOccHaut);
      if (d.amortPct != null) setAmortPct(d.amortPct);
      if (d.amortMode != null) setAmortMode(d.amortMode);
      if (d.amortAuto !== true && (d.amortMode || d.amortAuto === false) &&
          Number.isInteger(d.amortDureeEnsemble) && d.amortDureeEnsemble >= 5 && d.amortDureeEnsemble <= 100) {
        setDureeManuelle(d.amortDureeEnsemble);
      }
      if (d.amortDureeMobilier != null) setAmortDureeMobilier(d.amortDureeMobilier);
      if (d.amortDureeTravaux != null) setAmortDureeTravaux(d.amortDureeTravaux);
      if (d.amortDureeNotaire != null) setAmortDureeNotaire(d.amortDureeNotaire);
      if (Array.isArray(d.composants) && d.composants.every((c: typeof composants[number]) =>
        Number.isInteger(c.duree) && c.duree > 0 && c.duree <= 100 && Number.isInteger(c.pct) && c.pct >= 0
      ) && d.composants.reduce((total: number, c: typeof composants[number]) => total + c.pct, 0) === 100) {
        setComposants(d.composants);
      }
      if (d.selectedRegime != null) setChoixManuel(d.selectedRegime);

      // Reprendre les valeurs sauvegardées sans décompter une nouvelle simulation.
      if (params.get("open") === "1") {
        setVueSaisie("formulaire");
        setShowResults(true);
        if (d.isSaisonnier ? Number(d.prixNuitee) > 0 : Number(d.form?.loyer) > 0) {
          setEtape(params.get("etape") === "bilan" ? "bilan" : "analyse");
        }
        onShowResults?.(true);
        setSliderMax(Math.max(200, 2 * Number(d.form?.loyer || 1000)));
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("open");
        cleanUrl.searchParams.delete("etape");
        window.history.replaceState({}, "", cleanUrl.toString());
      }
    } catch { /* ignore */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // L'analyse, le réglage de l'amortissement et le bilan partagent la même projection.
  const formCalcul = useMemo(() => isSaisonnier ? { ...form, loyer: "", chargesLoyer: "0" } : form, [form, isSaisonnier]);
  const simulation = useMemo(() => {
    if (!showResults) return null;
    if (isSaisonnier && (!(Number(prixNuitee) > 0) || !occupationValide({ bas: tauxOccBas, moyen: tauxOccMoyen, haut: tauxOccHaut }))) return null;
    const nuit = (taux: string) => loyerSaisonnier(Number(prixNuitee), Number(taux));
    const mode = amortMode ?? "ensemble";
    const etude = simulerAmortissement(formCalcul, isSaisonnier ? nuit(tauxOccMoyen) : Number(formCalcul.loyer) || 0,
      { amortPct, amortMode: mode, composants, isSaisonnier, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire },
      dureeManuelle);
    if (!etude) return null;
    // Un seul plan d'amortissement pour toutes les hypothèses d'occupation.
    const scenario = (taux: string) => computeResultats(formCalcul, nuit(taux), amortPct, mode, etude.duree,
      composants, true, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire);
    return { ...etude, triple: isSaisonnier ? {
      bas: scenario(tauxOccBas), moyen: etude.resultat, haut: scenario(tauxOccHaut),
    } : null };
  }, [showResults, formCalcul, isSaisonnier, prixNuitee, tauxOccBas, tauxOccMoyen, tauxOccHaut,
      amortPct, amortMode, dureeManuelle, composants, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire]);
  const resultats = simulation?.resultat ?? null;
  const resultatsTriple = simulation?.triple ?? null;
  const amortDureeEnsemble = simulation?.duree ?? dureeManuelle ?? 25;

  useEffect(() => {
    if (!brouillonLu) return;
    // Sauvegarde automatique à chaque changement
    try {
      sessionStorage.setItem(FORM_KEY, JSON.stringify({
        form, isSaisonnier, prixNuitee, tauxOccBas, tauxOccMoyen, tauxOccHaut,
        amortPct, amortMode, amortDureeEnsemble, amortAuto: dureeManuelle === null,
        amortDureeMobilier, amortDureeTravaux, amortDureeNotaire,
        composants, selectedRegime: choixManuel, annonceLue, estimations,
      }));
    } catch { /* ignore */ }
  }, [brouillonLu, form, isSaisonnier, prixNuitee, tauxOccBas, tauxOccMoyen, tauxOccHaut,
      amortPct, amortMode, amortDureeEnsemble, dureeManuelle,
      amortDureeMobilier, amortDureeTravaux, amortDureeNotaire,
      composants, choixManuel, annonceLue, estimations]);

  // Sans choix explicite, le régime suit le meilleur cash-flow de l’année 1.
  const selectedRegime = choixManuel ?? (resultats ? comparerRegimes(resultats).meilleur : null) ?? "reel";

  // Helpers pour lire le plan et les compteurs localStorage
  const isAmortBlocked = (): boolean => {
    if (typeof window === "undefined") return false;
    if (currentPlan === "starter" || currentPlan === "pro") return false;
    const last = localStorage.getItem("lmnp_amort_last_used");
    const today = new Date().toISOString().slice(0, 10);
    return last === today;
  };

  const markAmortUsed = () => {
    if (typeof window === "undefined") return;
    if (currentPlan === "starter" || currentPlan === "pro") return;
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("lmnp_amort_last_used", today);
  };

  const getPdfWeekCount = (): number => {
    if (typeof window === "undefined") return 0;
    const stored = localStorage.getItem("lmnp_pdf_week_count");
    if (!stored) return 0;
    try {
      const { count, weekStart } = JSON.parse(stored);
      const currentWeekStart = getWeekStart();
      if (weekStart !== currentWeekStart) return 0;
      return count ?? 0;
    } catch { return 0; }
  };

  const incrementPdfWeekCount = () => {
    if (typeof window === "undefined") return;
    const count = getPdfWeekCount() + 1;
    localStorage.setItem("lmnp_pdf_week_count", JSON.stringify({ count, weekStart: getWeekStart() }));
  };

  const SIM_LIMIT = 6;
  const getSimDayCount = (): number => {
    if (typeof window === "undefined") return 0;
    try {
      const stored = localStorage.getItem("lmnp_sim_day_count");
      if (!stored) return 0;
      const { count, date } = JSON.parse(stored);
      const today = new Date().toISOString().slice(0, 10);
      if (date !== today) return 0;
      return count ?? 0;
    } catch { return 0; }
  };
  const incrementSimDayCount = () => {
    if (typeof window === "undefined") return;
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("lmnp_sim_day_count", JSON.stringify({ count: getSimDayCount() + 1, date: today }));
  };
  const isSimBlocked = (): boolean => {
    if (typeof window === "undefined") return false;
    if (currentPlan === "starter" || currentPlan === "pro") return false;
    return getSimDayCount() >= SIM_LIMIT;
  };

  const getWeekStart = (): string => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff)).toISOString().slice(0, 10);
  };
  useEffect(() => {
    if (etape === "analyse" && resultats && compterAuPremierCalcul.current) {
      compterAuPremierCalcul.current = false;
      incrementSimDayCount();
    }
  });

  const profilModifie = useRef(false);
  const updateField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    if (["apport", "duree", "taux", "assuranceEmprunteur", "tmi", "gestionLocativePct"].includes(key)) {
      profilModifie.current = true;
    }
    const stripped = typeof value === "string" && key !== "assurancePNO" ? stripLeadingZeros(value) : value;
    setForm(prev => ({ ...prev, [key]: stripped }));
  }, []);

  const handleBlur = useCallback((field: keyof FormState) => {
    setForm(prev => ({ ...prev, [field]: stripLeadingZeros(prev[field] as string) }));
  }, []);

  useEffect(() => {
    // Après un import, le notaire et les charges viennent déjà de l'annonce
    // ou de l'estimation : on ne les recalcule pas par-dessus.
    if (prixVientDeLAnnonce.current) { prixVientDeLAnnonce.current = false; return; }
    const prix = parseFloat(form.prix) || 0;
    if (prix > 0) {
      const notaire = Math.round(prix * tauxNotaire(annonceLue));
      const chargesCopro = Math.round(prix * 0.01);
      if (estimations.some(e => e.champ === "notaire")) {
        setEstimations(prev => prev.map(e => e.champ === "notaire"
          ? { ...e, valeur: String(notaire), affichage: notaire.toLocaleString("fr-FR") + " €" } : e));
      }
      setForm(prev => ({
        ...prev,
        notaire: annonceLue && !champsEstimes.has("notaire") && prev.notaire ? prev.notaire : notaire.toString(),
        chargesCopro: annonceLue && prev.chargesCopro ? prev.chargesCopro : chargesCopro.toString(),
      }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.prix]);

  const handleSimuler = (f: FormState = form) => {
    if (!(Number(f.prix) > 0)) {
      document.getElementById("prix-bien")?.focus();
      return;
    }
    if (isSimBlocked()) { setShowSimLimite(true); return; }
    compterAuPremierCalcul.current = true;
    setSliderMax(Math.max(200, 2 * Number(f.loyer || 1000)));
    setShowResults(true);
    onShowResults?.(true);
    setChoixManuel(null);
    setEtape("montants");
    window.scrollTo({ top: 0 });
  };

  const modifierProjet = (ancre = "formulaire-bien") => {
    setShowResults(false);
    onShowResults?.(false);
    requestAnimationFrame(() => document.getElementById(ancre)?.scrollIntoView({ block: "start" }));
  };

  /* ── Import d'une annonce ────────────────────────────────────────────── */

  // À chaque import, conserver le financement personnel, jamais les chiffres
  // du bien précédent (notamment le loyer si la ville est hors observatoire).
  const remplirBien = (a: AnnonceExtraite, champs: Record<string, string>, estims: Estimation[]) => {
    const prix = a.prix ? String(Math.round(a.prix)) : "";
    prixVientDeLAnnonce.current = prix !== form.prix && !!champs.notaire;
    const loyer = Number(champs.loyer ?? a.loyerMensuel ?? 0);
    setForm(prev => ({
      ...prev,
      type: a.type ?? "ap",
      prix,
      surface: String(a.surface ?? ""),
      villeKey: a.villeKey ?? "",
      villeLabel: a.villeLabel ?? "",
      travaux: "0", chargesLoyer: "0",
      mobilier: "",
      notaire: champs.notaire ?? (a.prix ? String(Math.round(a.prix * tauxNotaire(a))) : ""),
      loyer: loyer ? String(loyer) : "",
      chargesCopro: champs.chargesCopro ?? (a.chargesCoproMensuelles ? String(Math.round(a.chargesCoproMensuelles * 12)) : ""),
      taxeFonciere: champs.taxeFonciere ?? String(a.taxeFonciere ?? ""),
      assurancePNO: champs.assurancePNO ?? "",
      entretienCourant: "",
      comptabilite: champs.comptabilite ?? "",
    }));
    setIsSaisonnier(false);
    setPrixNuitee("");
    setAmortMode(null);
    setDureeManuelle(null);
    setAmortPct(85);
    setComposants(composantsParDefaut);
    setAmortDureeMobilier(10);
    setAmortDureeTravaux(20);
    setAmortDureeNotaire(25);
    setShowResults(false);
    setChoixManuel(null);
    setAnnonceLue(a);
    setEstimations(estims);
  };

  const lancerLectureAnnonce = async (contenu?: string) => {
    const url = annonceUrl.trim();
    if (annonceEnCours) return;
    if (!partage && !url && !contenu) { setAnnonceErreur("Collez d’abord le lien de l’annonce."); return; }

    const controleur = new AbortController();
    lecture.current = controleur;
    const delai = window.setTimeout(() => controleur.abort(), 32000);
    setLots([]);
    setAnnonceEnCours(true);
    setShowProfil(true);
    setAnnonceErreur(null);
    setAnnoncePartielle(null);
    try {
      const rep = await fetch("/api/annonce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(partage ? { fiche } : { url, contenu: contenu ?? "" }),
        signal: controleur.signal,
      });
      const data = await rep.json();
      if (lecture.current !== controleur) return;
      if (!data?.ok) {
        setShowProfil(!!data?.lots?.length);
        setAnnonceErreur(data?.message ?? "L’annonce n’a pas pu être lue.");
        setAnnoncePartielle(data?.partielle ?? null);
        setLots(data?.lots ?? []);
        setMontrerColler(!data?.lots?.length);
        return;
      }
      setMontrerColler(false);
      setAnnonceContenu("");
      remplirBien(data.annonce, data.champs, data.estimations);
      if (partage) setFiche("");
    } catch {
      if (lecture.current !== controleur) return;
      setShowProfil(false);
      setMontrerColler(true);
      setAnnonceErreur("La lecture a échoué. Vous pouvez coller le texte de l’annonce ci-dessous.");
    } finally {
      window.clearTimeout(delai);
      if (lecture.current === controleur) {
        lecture.current = null;
        setAnnonceEnCours(false);
      }
    }
  };

  // Déplie le bloc « autres charges » quand il contient des montants estimés
  useEffect(() => {
    if (estimations.some(e => ["assurancePNO", "entretienCourant", "comptabilite", "gestionLocativePct"].includes(e.champ))) {
      setShowAutresCharges(true);
    }
  }, [estimations]);

  /** Le client a validé sa situation : on complète le formulaire et on simule. */
  const validerProfil = (p: ProfilInvestisseur, saisonnier: boolean) => {
    setIsSaisonnier(saisonnier);
    setShowProfil(false);
    profilModifie.current = true;
    const complet: FormState = {
      ...form,
      apport: p.apport,
      duree: p.duree,
      taux: p.taux,
      assuranceEmprunteur: p.assuranceEmprunteur,
      tmi: p.tmi,
      gestionLocativePct: p.gestionLocativePct,
    };
    setForm(complet);
    setVueSaisie("formulaire");
    handleSimuler(complet);
  };

  const repasserAuLien = () => {
    if (vueSaisie === "url") return;
    setShowResults(false);
    onShowResults?.(false);
    setVueSaisie("url");
    if (annonceLue) setAnnonceUrl("");
    window.scrollTo({ top: 0 });
    setLots([]);
    setAnnonceContenu("");
    setMontrerColler(false);
    setAnnoncePartielle(null);
    setAnnonceErreur(null);
  };

  const basculerManuel = () => {
    if (vueSaisie === "formulaire") return;
    if (!form.prix && !profilModifie.current) {
      const appliquer = (p: ProfilInvestisseur | null) => {
        if (p && !profilModifie.current) setForm(prev => ({
          ...prev, apport: p.apport, duree: p.duree, taux: p.taux, tmi: p.tmi,
          assuranceEmprunteur: p.assuranceEmprunteur, gestionLocativePct: p.gestionLocativePct,
        }));
      };
      const adresse = user?.primaryEmailAddress;
      if (user) chargerProfilCompte(adresse?.verification.status === "verified" ? adresse.emailAddress : undefined).then(appliquer);
      else appliquer(lireProfilLocal());
    }
    if (annoncePartielle) remplirBien(annoncePartielle, {}, []);
    setVueSaisie("formulaire");
    setAnnonceErreur(null);
  };

  /** Style d'un champ : les montants estimés sont signalés en bleu. */
  const styleChamp = (cle: string, defaut: React.CSSProperties = INPUT_STYLE): React.CSSProperties =>
    champsEstimes.has(cle)
      ? { background: "rgba(42,92,138,0.08)", border: "1.5px solid #2A5C8A", color: "#194F80" }
      : defaut;

  const handleAjuster = () => {
    setEtape("bilan");
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  const redirectToRapport = () => {
    const sessionId = `pro_${Date.now()}`;
    sessionStorage.setItem("lmnp_simulation_data", JSON.stringify({
      form: formCalcul,
      bienInfo: { pieces: annonceLue?.pieces ? String(annonceLue.pieces) : "" },
      amortPct,
      amortMode: amortMode ?? "ensemble",
      amortDureeEnsemble,
      amortDureeMobilier,
      amortDureeTravaux,
      amortDureeNotaire,
      composants,
      isSaisonnier,
      prixNuitee,
      tauxOccBas,
      tauxOccMoyen,
      tauxOccHaut,
      resultatsTriple,
      selectedRegime,
      savedAt: Date.now(),
    }));
    window.location.href = `/rapport?session_id=${sessionId}`;
  };

  const tauxAuto = tauxNotaire(annonceLue);
  const prixAchat = Number(form.prix);
  const tauxAffiche = prixAchat > 0 && Number(form.notaire) !== Math.round(prixAchat * tauxAuto)
    ? Number(form.notaire) / prixAchat : tauxAuto;
  const tauxFrais = tauxAffiche.toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 2 });
  const sectionStyle = { background: "#EDE7DC", border: "0.5px solid rgba(26,22,18,0.08)" };

  return (
    <section id="simulateur" className="scroll-mt-24 bg-[#F5F0E8]">
      {!showResults && (
        <EntreeSimulation manuel={vueSaisie === "formulaire"} enCours={annonceEnCours}
          onAnnonce={repasserAuLien} onManuel={basculerManuel} />
      )}
      <div className={`relative max-w-6xl mx-auto px-4 ${showResults ? "pt-5 md:pt-8 pb-16" : "-mt-28 pb-12"}`}>

        {/* ─── IMPORT D'ANNONCE ─── */}
        {vueSaisie === "url" && (
          <div className="max-w-3xl mx-auto text-center">
            <div className="rounded-3xl p-5 md:p-8 bg-[#FFFCF7] shadow-[0_12px_42px_rgba(70,31,16,0.12)]">
              <div className="flex flex-col md:flex-row gap-3">
                {partage ? (
                  <div className="flex-1 rounded-xl bg-[#F5F0E8] p-3 text-left text-sm text-[#4E1F12]">
                    <p className="font-semibold">Fiche partagée · Données à vérifier</p>
                    <p>{partage.type === "ap" ? "Appartement" : "Maison"}{partage.neuf ? " · Neuf" : ""} · {partage.villeLabel} ({partage.codePostal})</p>
                    <p>{partage.pieces} pièce{partage.pieces === 1 ? "" : "s"} · {partage.surface?.toLocaleString("fr-FR")} m² · <strong>{partage.prix?.toLocaleString("fr-FR")} €</strong></p>
                    <button className="underline mt-1" type="button" disabled={annonceEnCours} onClick={() => setFiche("")}>Entrer un autre lien</button>
                  </div>
                ) : <input type="url" inputMode="url" aria-label="Lien de l’annonce" autoComplete="url"
                  disabled={annonceEnCours} value={annonceUrl}
                  onChange={e => { setAnnonceUrl(e.target.value); setLots([]); setAnnonceErreur(null); setAnnoncePartielle(null); setAnnonceContenu(""); setMontrerColler(false); }}
                  onKeyDown={e => { if (e.key === "Enter") lancerLectureAnnonce(); }}
                  placeholder="Collez le lien de l’annonce"
                  className="flex-1 min-w-0 px-4 md:px-5 py-4 text-base rounded-xl bg-[#F5F0E8] border border-[#4E1F12]/15 text-[#1A1612] placeholder:text-[#79675D] focus:outline-none focus:ring-2 focus:ring-[#C95B2A]"
                />}
                <button type="button" onClick={() => lancerLectureAnnonce()} disabled={annonceEnCours}
                  className="flex items-center justify-center gap-3 px-6 py-4 text-base font-semibold rounded-xl transition-colors bg-[#C25424] hover:bg-[#A94319] text-white disabled:cursor-wait disabled:opacity-80">
                  {annonceEnCours ? "Lecture en cours…" : "Lancer la simulation"}
                  {annonceEnCours ? <span aria-hidden="true" className="h-5 w-5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" /> :
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 12h16m-7-7 7 7-7 7" />
                    </svg>}
                </button>
              </div>

              {annoncePartielle && (
                <button type="button" onClick={basculerManuel} disabled={annonceEnCours}
                  className="mt-5 text-sm font-medium underline underline-offset-4 decoration-[#4E1F12]/35 text-[#673520] hover:decoration-current">
                  Compléter les données récupérées
                </button>
              )}
              <div aria-live="polite">
                {annonceEnCours && <p className="text-sm mt-4">Lecture de l’annonce en cours… Cela peut prendre quelques secondes.</p>}
                {annonceErreur && <p role="alert" className="mt-4 text-sm text-[#8A2E20]">{annonceErreur}</p>}
                {annoncePartielle && (
                  <p className="text-sm mt-2 text-[#4E1F12]">
                    Données récupérées · {[
                      annoncePartielle.type === "ma" ? "Maison" : annoncePartielle.type === "ap" ? "Appartement" : null,
                      annoncePartielle.prix ? annoncePartielle.prix.toLocaleString("fr-FR") + " €" : null,
                      annoncePartielle.pieces ? annoncePartielle.pieces + (annoncePartielle.pieces === 1 ? " pièce" : " pièces") : null,
                      annoncePartielle.surface ? annoncePartielle.surface + " m²" : null,
                      annoncePartielle.villeLabel,
                    ].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              {(annonceErreur || montrerColler || annonceContenu) && <button type="button" className="mt-4 text-sm font-medium underline underline-offset-4 text-[#803B20]"
                disabled={annonceEnCours} aria-expanded={montrerColler} aria-controls="texte-annonce"
                onClick={() => setMontrerColler(!montrerColler)}>
                {montrerColler ? "Masquer la saisie par texte" : "Ou coller le texte de l’annonce"}
              </button>}
              <div id="texte-annonce" hidden={!montrerColler} className="mt-4 rounded-xl p-4 text-left bg-[#F5F0E8]">
                <label htmlFor="extrait-annonce" className="block text-sm font-semibold text-[#4E1F12]">
                  Copiez le prix, la surface, la ville et la description du bien.
                </label>
                <p className="text-xs mt-1 mb-3 text-[#675950]">Un court extrait suffit. Évitez les coordonnées du vendeur.</p>
                <textarea id="extrait-annonce" rows={4} maxLength={100000}
                  disabled={annonceEnCours} value={annonceContenu}
                  onChange={e => { setAnnonceContenu(e.target.value); setAnnoncePartielle(null); setAnnonceErreur(null); }}
                  placeholder="Ex. Appartement T2 à Nantes, 42 m², 189 000 €, charges de 85 €/mois"
                  className="w-full px-3 py-2.5 text-sm rounded-lg resize-y focus:outline-none focus:ring-1 focus:ring-[#C95B2A]"
                  style={{ background: "#FDFBF7", border: "0.5px solid rgba(26,22,18,0.15)", color: "#1A1612" }}
                />
                <button type="button" onClick={() => lancerLectureAnnonce(annonceContenu)}
                  disabled={annonceEnCours || !annonceContenu.trim()}
                  className="mt-2 w-full md:w-auto px-6 py-3 rounded-lg text-sm font-semibold bg-[#1A704D] text-white disabled:opacity-50">
                  Préremplir avec ce texte →
                </button>
              </div>

            </div>
          </div>
        )}

        {/* ─── FORM ─── */}
        {!showResults && vueSaisie === "formulaire" && <div id="formulaire-bien" className="scroll-mt-24 md:scroll-mt-28 rounded-xl p-4 sm:p-6 md:p-8 mb-6" style={sectionStyle}>

          {/* Bandeau de l'annonce importée / retour au lien */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-5" style={{ borderBottom: "0.5px solid rgba(26,22,18,0.1)" }}>
            {annonceLue ? (
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex-shrink-0 text-[13px] mt-0.5" style={{ color: "#1A7A52" }}>✓</span>
                <div className="min-w-0">
                  <div className="text-[12px] font-bold" style={{ color: "#1A7A52" }}>
                    {annonceLue.source === "Texte collé" ? "Annonce importée depuis le texte" : "Annonce importée · " + annonceLue.source}
                  </div>
                  <div className="text-[12.5px] mt-0.5 break-words" style={{ color: "rgba(26,22,18,0.6)", maxWidth: 420 }}>
                    {[
                      annonceLue.type === "ma" ? "Maison" : annonceLue.type === "ap" ? "Appartement" : null,
                      annonceLue.pieces && annonceLue.pieces + (annonceLue.pieces === 1 ? " pièce" : " pièces"),
                      annonceLue.surface && annonceLue.surface + " m²",
                      annonceLue.villeLabel, annonceLue.codePostal,
                    ].filter(Boolean).join(" · ") || annonceLue.titre || annonceLue.url}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[13px]" style={{ color: "rgba(26,22,18,0.55)" }}>
                Saisie manuelle — renseignez le bien et votre financement.
              </p>
            )}
            <button onClick={repasserAuLien}
              className="text-[13px] font-semibold px-4 py-2.5 rounded-lg transition-opacity hover:opacity-[0.88]"
              style={{ background: "rgba(201,91,42,0.1)", color: "#C95B2A", border: "1px solid rgba(201,91,42,0.28)", cursor: "pointer" }}>
              {annonceLue ? "Importer une autre annonce" : "Entrer le lien de l'annonce"}
            </button>
          </div>

          {annonceLue?.sourceWeb && (
            <p role="status" className="mb-4 rounded-lg bg-[#F5F0E8] p-4 text-sm text-[#4E1F12]">
              Données retrouvées par recherche web avec OpenAI. Vérifiez le prix et la surface sur{" "}
              <a className="font-semibold underline" target="_blank" rel="noopener noreferrer" href={annonceLue.sourceWeb}>
                l’annonce {annonceLue.source}
              </a> avant de simuler.
            </p>
          )}

          {annonceLue && (!Number(form.prix)) && (
            <p role="status" className="mb-4 text-sm font-medium text-[#8A2E20]">
              Complétez le prix d’achat pour lancer la simulation.
            </p>
          )}

          {/* Légende des montants estimés */}
          {champsEstimes.size > 0 && (
            <div id="legende-estimations" className="scroll-mt-40 md:scroll-mt-28 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-4 py-3 mb-6"
              style={{ background: "rgba(42,92,138,0.07)", border: "1px solid rgba(42,92,138,0.22)" }}>
              <span className="inline-block w-4 h-4 rounded flex-shrink-0"
                style={{ background: "rgba(42,92,138,0.12)", border: "1.5px solid #2A5C8A" }} />
              <p className="text-[12.5px] flex-1 min-w-0" style={{ color: "rgba(26,22,18,0.75)", lineHeight: 1.55 }}>
                Les champs encadrés en bleu sont des estimations.
                Remplacez-les par vos chiffres dès que vous les avez.
              </p>
              {estimationsActives.length > 0 && (
                <button onClick={() => setShowEstimees(true)}
                  className="text-[12.5px] font-bold underline whitespace-nowrap"
                  style={{ color: "#2A5C8A", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                  Voir le détail
                </button>
              )}
            </div>
          )}


          {/* Grid 2 cols */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

            {/* ── LEFT : Bien & Financement ── */}
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 items-center justify-between" style={{ minHeight: 38 }}>
                <p className={LABEL} style={{ opacity: 1, color: "#1A1612", marginBottom: 0 }}>Bien &amp; Financement</p>
                {/* Saisonnier button — mobile only, top-right of form */}
                <button
                  onClick={() => setIsSaisonnier(!isSaisonnier)}
                  className="lg:hidden flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all"
                  style={{
                    background: isSaisonnier ? "rgba(26,82,122,0.1)" : "#F5F0E8",
                    border: isSaisonnier ? "1.5px solid #26527A" : "0.5px solid rgba(26,22,18,0.18)",
                    color: isSaisonnier ? "#26527A" : "rgba(26,22,18,0.55)",
                  }}>
                  <span className="w-3.5 h-3.5 rounded flex items-center justify-center flex-shrink-0"
                    style={{ background: isSaisonnier ? "#26527A" : "transparent", border: isSaisonnier ? "none" : "1.5px solid rgba(26,22,18,0.3)" }}>
                    {isSaisonnier && <span className="text-white text-[9px] leading-none font-bold">✓</span>}
                  </span>
                  Location saisonnière
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col">
                  <label className={LABEL} style={{ minHeight: "2.5em", display: "block" }}>Prix d&apos;achat (€) · Notaire {tauxFrais}</label>
                  <input id="prix-bien" type="number" value={form.prix}
                    onChange={e => updateField("prix", e.target.value)}
                    onBlur={() => handleBlur("prix")}
                    placeholder="250 000" className={INPUT} style={styleChamp("prix")} />
                </div>
                <div className="flex flex-col">
                  <label className={LABEL} style={{ minHeight: "2.5em" }}>Travaux (€)</label>
                  <input type="number" value={form.travaux}
                    onChange={e => updateField("travaux", e.target.value)}
                    onBlur={() => handleBlur("travaux")}
                    placeholder="0" className={INPUT} style={INPUT_STYLE} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className={LABEL}>Mobilier (€)</label>
                  <input type="number" value={form.mobilier}
                    onChange={e => updateField("mobilier", e.target.value)}
                    onBlur={() => handleBlur("mobilier")}
                    className={INPUT} style={styleChamp("mobilier")} />
                </div>
                <div>
                  <label className={LABEL}>Frais de notaire (€)</label>
                  <input type="number" value={form.notaire}
                    onChange={e => updateField("notaire", e.target.value)}
                    onBlur={() => handleBlur("notaire")}
                    className={INPUT} style={styleChamp("notaire", AUTO_STYLE)} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>Apport personnel (€)</label>
                  <input type="number" value={form.apport}
                    onChange={e => updateField("apport", e.target.value)}
                    onBlur={() => handleBlur("apport")}
                    placeholder="0" className={INPUT} style={INPUT_STYLE} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className={LABEL} htmlFor="taxe-fonciere">Taxe foncière/an (€)</label>
                  <input id="taxe-fonciere" type="number" value={form.taxeFonciere}
                    onChange={e => updateField("taxeFonciere", e.target.value)}
                    onBlur={() => handleBlur("taxeFonciere")}
                    placeholder="À renseigner" className={INPUT} style={styleChamp("taxeFonciere")} />
                </div>
                <div>
                  <label className={LABEL}>
                    Charges copropriété/an (€)
                    {form.type !== "ap" && <span className="ml-1 text-[10px] normal-case tracking-normal" style={{ color: "rgba(26,22,18,0.35)" }}>maison</span>}
                  </label>
                  <input type="number" value={form.chargesCopro}
                    onChange={e => updateField("chargesCopro", e.target.value)}
                    onBlur={() => handleBlur("chargesCopro")}
                    placeholder="0"
                    className={INPUT}
                    style={styleChamp("chargesCopro", form.chargesCopro && parseFloat(form.chargesCopro) > 0 ? AUTO_STYLE : INPUT_STYLE)} />
                </div>
              </div>

              {/* Durée crédit — slider */}
              <div>
                <label className={LABEL}>
                  Durée du crédit —{" "}
                  <span style={{ color: "#C95B2A", fontWeight: 700, fontSize: "1rem" }}>{form.duree} ans</span>
                </label>
                <input type="range" min={7} max={30} step={1} value={form.duree}
                  onChange={e => updateField("duree", parseInt(e.target.value))}
                  className="w-full mt-1" />
                <div className="flex justify-between text-[10px] mt-0.5" style={{ color: "rgba(26,22,18,0.4)" }}>
                  <span>7 ans</span>
                  <span>30 ans</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>Taux d&apos;intérêt annuel</label>
                  <div className="flex items-center gap-1.5">
                    <input type="number" step="0.1" value={form.taux}
                      onChange={e => updateField("taux", e.target.value)}
                      onBlur={() => handleBlur("taux")}
                      placeholder="3.5" className={INPUT} style={{ ...INPUT_STYLE, width: "80px" }} />
                    <span className="text-xs font-medium" style={{ color: "rgba(26,22,18,0.45)" }}>%</span>
                  </div>
                </div>
                <div>
                  <label className={LABEL}>Assurance emprunteur</label>
                  <div className="flex items-center gap-1.5">
                    <input type="number" step="0.01" min="0" max="1" value={form.assuranceEmprunteur}
                      onChange={e => updateField("assuranceEmprunteur", e.target.value)}
                      onBlur={() => handleBlur("assuranceEmprunteur")}
                      placeholder="0.25" className={INPUT} style={{ ...INPUT_STYLE, width: "80px" }} />
                    <span className="text-xs font-medium" style={{ color: "rgba(26,22,18,0.45)" }}>%</span>
                  </div>
                  {(() => {
                    const pct = parseFloat(form.assuranceEmprunteur) || 0;
                    const capital = resultats?.montantCredit ?? 0;
                    const annuel = capital * pct / 100;
                    return capital > 0 && pct > 0 ? (
                      <p className="text-sm font-semibold mt-1" style={{ color: "#C95B2A" }}>
                        = {new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(annuel)}/an
                        <span className="text-[10px] font-normal ml-1" style={{ color: "rgba(26,22,18,0.4)" }}>· charge financière déductible</span>
                      </p>
                    ) : (
                      <p className="text-[10px] mt-1" style={{ color: "rgba(26,22,18,0.4)" }}>% du capital emprunté · déductible</p>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* ── RIGHT : Loyer ── */}
            <div>
              {/* Mobile separator */}
              <div className="lg:hidden" style={{ borderTop: "1.5px solid rgba(26,22,18,0.1)", marginTop: 8, marginBottom: 16 }} />
              <div className="space-y-4">
              <div className="flex items-center justify-between" style={{ minHeight: 38 }}>
                <p className={LABEL} style={{ opacity: 1, color: "#1A1612", marginBottom: 0 }}>Loyer</p>
                <button
                  onClick={() => setIsSaisonnier(!isSaisonnier)}
                  className="hidden lg:flex items-center gap-2 px-3.5 py-2 rounded-md text-sm font-medium transition-all"
                  style={{
                    background: isSaisonnier ? "rgba(26,82,122,0.1)" : "#F5F0E8",
                    border: isSaisonnier ? "1.5px solid #26527A" : "0.5px solid rgba(26,22,18,0.18)",
                    color: isSaisonnier ? "#26527A" : "rgba(26,22,18,0.55)",
                  }}>
                  <span className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                    style={{
                      background: isSaisonnier ? "#26527A" : "transparent",
                      border: isSaisonnier ? "none" : "1.5px solid rgba(26,22,18,0.3)",
                    }}>
                    {isSaisonnier && <span className="text-white text-[10px] leading-none font-bold">✓</span>}
                  </span>
                  Location Saisonnière
                </button>
              </div>

              {/* Loyer mensuel ou Saisonnier */}
              {isSaisonnier ? (
                <div className="space-y-3 rounded-xl p-4" style={{ background: "rgba(38,82,122,0.05)", border: "1px solid rgba(38,82,122,0.2)" }}>
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em]" style={{ color: "#26527A" }}>Location Saisonnière</div>
                  <div>
                    <label className={LABEL}>Prix moyen par nuitée</label>
                    <div className="relative">
                      <input type="number" value={prixNuitee}
                        onChange={e => setPrixNuitee(e.target.value)}
                        placeholder="Ex : 80" className={INPUT} style={{ ...INPUT_STYLE, paddingRight: "28px" }} />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium pointer-events-none"
                        style={{ color: "rgba(26,22,18,0.45)" }}>€</span>
                    </div>
                  </div>
                  <div>
                    <label className={LABEL}>Taux d&apos;occupation estimé</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: "Bas", val: tauxOccBas, set: setTauxOccBas, placeholder: "20" },
                        { label: "Moyen", val: tauxOccMoyen, set: setTauxOccMoyen, placeholder: "35" },
                        { label: "Haut", val: tauxOccHaut, set: setTauxOccHaut, placeholder: "45" },
                      ].map(({ label, val, set, placeholder }) => {
                        const taux = parseFloat(val) || parseFloat(placeholder) || 0;
                        const nuits = Math.round(taux / 100 * 365);
                        return (
                          <div key={label}>
                            <div className="text-xs font-medium text-center mb-1" style={{ color: "#1A1612" }}>{label}</div>
                            <div className="relative">
                              <input type="number" value={val} onChange={e => set(e.target.value)}
                                placeholder={placeholder} className={INPUT}
                                style={{ ...INPUT_STYLE, textAlign: "center", paddingRight: "22px" }} />
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs pointer-events-none"
                                style={{ color: "rgba(26,22,18,0.45)" }}>%</span>
                            </div>
                            <div className="text-xs font-semibold text-center mt-1" style={{ color: "#C95B2A" }}>{nuits} nuits/an</div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[11px] mt-2" style={{ color: "#1A1612", lineHeight: 1.5 }}>
                      Les calculs de rentabilité approfondis sont effectués avec l&apos;estimation <strong>Moyenne</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col">
                    <label className={LABEL} style={{ minHeight: "2.5em" }}>Loyer HC / mois (€)</label>
                    <input id="loyer-bien" type="number" value={form.loyer}
                      onChange={e => updateField("loyer", e.target.value)}
                      onBlur={() => handleBlur("loyer")}
                      placeholder="Ex : 1 100" className={INPUT} style={styleChamp("loyer")} />
                    <p className="text-[10px] mt-1" style={{ color: "rgba(26,22,18,0.4)" }}>Hors charges locataire</p>
                  </div>
                  <div className="flex flex-col">
                    <label className={LABEL} style={{ minHeight: "2.5em" }}>Charges locataire / mois (€)</label>
                    <input type="number" value={form.chargesLoyer}
                      onChange={e => updateField("chargesLoyer", e.target.value)}
                      onBlur={() => handleBlur("chargesLoyer")}
                      placeholder="0" className={INPUT} style={INPUT_STYLE} />
                    <p className="text-[10px] mt-1" style={{ color: "rgba(26,22,18,0.4)" }}>Neutral — non inclus dans le rendement</p>
                  </div>
                </div>
              )}

              {/* TMI */}
              <div>
                <label className={LABEL}>
                  Tranche marginale d&apos;imposition (TMI)
                  <span className="relative group inline-flex items-center justify-center ml-1.5 align-middle">
                    <span className="w-4 h-4 rounded-full border border-current text-[9px] font-bold inline-flex items-center justify-center cursor-default select-none" style={{ color: "rgba(26,22,18,0.45)", borderColor: "rgba(26,22,18,0.35)" }}>?</span>
                    <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 hidden group-hover:block w-64 rounded-lg shadow-lg text-left"
                      style={{ background: "#1A1612", color: "#F5F0E8", padding: "10px 12px", fontSize: "11px", lineHeight: "1.5" }}>
                      <span className="block font-semibold mb-1.5" style={{ fontSize: "11.5px" }}>Taux Marginal d&apos;Imposition</span>
                      <span className="block mb-2" style={{ color: "rgba(245,240,232,0.75)" }}>Taux qui s&apos;applique à la tranche la plus élevée de vos revenus.</span>
                      <table className="w-full" style={{ borderCollapse: "collapse", fontSize: "10px" }}>
                        <thead>
                          <tr style={{ borderBottom: "1px solid rgba(245,240,232,0.2)" }}>
                            <th className="text-left pb-1" style={{ color: "rgba(245,240,232,0.55)", fontWeight: 500 }}>Tranche</th>
                            <th className="text-right pb-1" style={{ color: "rgba(245,240,232,0.55)", fontWeight: 500 }}>TMI</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            ["Jusqu'à 10 225 €", "0 %"],
                            ["10 226 € – 26 070 €", "11 %"],
                            ["26 071 € – 74 545 €", "30 %"],
                            ["74 546 € – 160 336 €", "41 %"],
                            ["Plus de 160 336 €", "45 %"],
                          ].map(([tranche, taux]) => (
                            <tr key={taux} style={{ borderBottom: "1px solid rgba(245,240,232,0.08)" }}>
                              <td className="py-0.5" style={{ color: "rgba(245,240,232,0.85)" }}>{tranche}</td>
                              <td className="text-right py-0.5 font-semibold">{taux}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <span className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0" style={{ borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: "6px solid #1A1612" }} />
                    </span>
                  </span>
                </label>
                <div className="flex rounded-md overflow-hidden" style={{ border: "0.5px solid rgba(26,22,18,0.12)" }}>
                  {([0, 11, 30, 41, 45] as TMI[]).map(t => (
                    <button key={t} onClick={() => updateField("tmi", t)}
                      className="flex-1 py-2.5 text-xs font-medium transition-colors"
                      style={{
                        background: form.tmi === t ? "#1A1612" : "#F5F0E8",
                        color: form.tmi === t ? "#F5F0E8" : "rgba(26,22,18,0.55)",
                      }}>
                      {t}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Autres charges — expandable */}
              {(() => {
                const pnoPct = parseFloat(form.assurancePNO) || 0;
                const gestionPct = parseFloat(form.gestionLocativePct) || 0;
                // Pour saisonnier : utiliser le revenu moyen estimé pour l'affichage
                const loyerHC = isSaisonnier
                  ? loyerSaisonnier(parseFloat(prixNuitee) || 0, parseFloat(tauxOccMoyen) || 0)
                  : parseFloat(form.loyer) || 0;
                const loyerAnnuelUI = loyerHC * 12;
                const assurancePNOEur = loyerAnnuelUI * (pnoPct / 100);
                const gestionLocative = loyerAnnuelUI * (gestionPct / 100);
                const entretien = parseFloat(form.entretienCourant) || 0;
                const compta = parseFloat(form.comptabilite) || 0;
                const total = assurancePNOEur + gestionLocative + entretien + compta;
                return (
                  <div className="rounded-xl overflow-hidden" style={{ border: "0.5px solid rgba(26,22,18,0.12)" }}>
                    <button
                      onClick={() => setShowAutresCharges(v => !v)}
                      className="w-full flex items-center justify-between px-4 py-3 text-left transition-opacity hover:opacity-80"
                      style={{ background: "#EDE7DC" }}>
                      <div>
                        <span className="text-xs font-medium uppercase tracking-[0.12em]" style={{ color: "rgba(26,22,18,0.55)" }}>
                          Autres charges déductibles
                        </span>
                        {total > 0 && (
                          <span className="ml-2 text-sm font-bold" style={{ color: "#C95B2A" }}>
                            {new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(total)}/an
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium" style={{ color: "#C95B2A" }}>
                        {showAutresCharges ? "▲ Réduire" : "▼ Détailler"}
                      </span>
                    </button>
                    {showAutresCharges && (
                      <div className="p-4 space-y-3" style={{ background: "#F5F0E8" }}>
                        {/* Popup avertissement loyer / nuitée */}
                        {showLoyerWarning && (
                          <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(26,22,18,0.45)" }}
                            onClick={() => setShowLoyerWarning(false)}>
                            <div className="rounded-2xl p-6 max-w-xs w-full mx-4 text-center shadow-2xl" style={{ background: "#F5F0E8" }}
                              onClick={e => e.stopPropagation()}>
                              <p className="text-sm font-medium mb-1" style={{ color: "#1A1612" }}>
                                {isSaisonnier ? "Prix par nuitée non renseigné" : "Loyer non renseigné"}
                              </p>
                              <p className="text-xs mb-4" style={{ color: "rgba(26,22,18,0.6)" }}>
                                {isSaisonnier
                                  ? "Renseigne d'abord le prix par nuitée pour estimer le montant de la gestion locative."
                                  : "Renseigne d'abord le loyer HC mensuel pour calculer le montant de la gestion locative."}
                              </p>
                              <button onClick={() => setShowLoyerWarning(false)}
                                className="px-5 py-2 rounded-xl text-sm font-medium" style={{ background: "#C95B2A", color: "#fff" }}>
                                OK
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Assurance Loyer impayé */}
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <label className={LABEL} style={{ margin: 0, flex: 1 }}>Assurance Loyer impayé (PNO / GLI)</label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="text" inputMode="decimal"
                                value={form.assurancePNO}
                                placeholder="~2.5%"
                                onChange={e => {
                                  const v = e.target.value.replace(",", ".");
                                  if (v === "" || (/^\d*\.?\d*$/.test(v) && Number(v) <= 100))
                                    updateField("assurancePNO", v);
                                }}
                                onBlur={() => handleBlur("assurancePNO")}
                                className={INPUT} style={{ ...styleChamp("assurancePNO"), width: "88px" }} />
                              <span className="text-xs" style={{ color: "rgba(26,22,18,0.45)", whiteSpace: "nowrap" }}>% loyer HC</span>
                            </div>
                          </div>
                          {pnoPct > 0 && loyerHC > 0 && (
                            <p className="text-xs font-medium mt-1" style={{ color: "#C95B2A" }}>
                              Soit {formatEuro(assurancePNOEur, 2)}/an
                            </p>
                          )}
                        </div>

                        {/* Gestion locative */}
                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <label className={LABEL} style={{ margin: 0, flex: 1 }}>Gestion locative</label>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="text" inputMode="decimal"
                                value={form.gestionLocativePct}
                                placeholder="~25%"
                                onClick={() => { if (!loyerHC && !(isSaisonnier && parseFloat(prixNuitee) > 0)) setShowLoyerWarning(true); }}
                                onChange={e => {
                                  const v = e.target.value.replace(",", ".");
                                  if (/^\d*\.?\d*$/.test(v) && (parseFloat(v) || 0) <= 70)
                                    updateField("gestionLocativePct", v);
                                }}
                                onBlur={() => handleBlur("gestionLocativePct")}
                                className={INPUT} style={{ ...INPUT_STYLE, width: "88px" }} />
                              <span className="text-xs" style={{ color: "rgba(26,22,18,0.45)", whiteSpace: "nowrap" }}>% loyer HC</span>
                            </div>
                          </div>
                          {gestionPct > 0 && loyerHC > 0 && (
                            <p className="text-xs font-medium mt-1" style={{ color: "#C95B2A" }}>
                              Soit {new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(gestionLocative)}/an
                            </p>
                          )}
                        </div>

                        {/* Entretien courant */}
                        <div className="flex items-center justify-between gap-3">
                          <label className={LABEL} style={{ margin: 0, flex: 1 }}>Entretien courant</label>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input type="number" value={form.entretienCourant}
                              onChange={e => updateField("entretienCourant", e.target.value)}
                              onBlur={() => handleBlur("entretienCourant")}
                              className={INPUT} style={{ ...styleChamp("entretienCourant"), width: "88px" }} />
                            <span className="text-xs" style={{ color: "rgba(26,22,18,0.45)", whiteSpace: "nowrap" }}>€/an</span>
                          </div>
                        </div>

                        {/* Comptabilité LMNP */}
                        <div className="flex items-center justify-between gap-3">
                          <label className={LABEL} style={{ margin: 0, flex: 1 }}>Comptabilité LMNP</label>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input type="number" value={form.comptabilite}
                              onChange={e => updateField("comptabilite", e.target.value)}
                              onBlur={() => handleBlur("comptabilite")}
                              placeholder="800" className={INPUT} style={{ ...styleChamp("comptabilite"), width: "88px" }} />
                            <span className="text-xs" style={{ color: "rgba(26,22,18,0.45)", whiteSpace: "nowrap" }}>€/an</span>
                          </div>
                        </div>
                        {/* Total */}
                        {total > 0 && (
                          <div className="pt-2 flex justify-between items-center" style={{ borderTop: "0.5px solid rgba(26,22,18,0.1)" }}>
                            <span className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: "rgba(26,22,18,0.5)" }}>Total autres charges</span>
                            <span className="text-sm font-medium" style={{ color: "#C95B2A" }}>
                              {new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(total)}/an
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              </div>
            </div>
          </div>
        </div>}

        {/* ─── BOUTON SIMULER ─── */}
        {!showResults && vueSaisie === "formulaire" && <div className="flex flex-wrap justify-end items-center gap-3 mb-10">
          {(() => {
            const remaining = Math.max(0, SIM_LIMIT - getSimDayCount());
            const blocked = isSimBlocked();
            return <>
              <span style={{ fontSize: 11, color: blocked ? "#B03A2A" : "rgba(26,22,18,0.45)" }}>
                {!isSubscribed && (blocked
                  ? "0 simulation restante aujourd'hui"
                  : remaining <= 3
                    ? `${remaining} simulation${remaining > 1 ? "s" : ""} restante${remaining > 1 ? "s" : ""} aujourd'hui`
                    : "")}
              </span>
              <button onClick={() => handleSimuler()}
                className="px-10 py-4 text-base font-medium transition-opacity hover:opacity-[0.88]"
                style={{ backgroundColor: "#C95B2A", color: "#F5F0E8", borderRadius: 8, letterSpacing: "0.02em" }}>
                Lancer la simulation →
              </button>
            </>;
          })()}
        </div>}

        {/* ─── RESULTS ─── */}
        {showResults && (etape === "montants" || !resultats) && (
          <>
            <RevenusLocation tauxNotaire={tauxFrais}
              bien={[form.villeLabel, Number(form.surface) > 0 && Number(form.surface).toLocaleString("fr-FR") + " m²",
                formatEuro(Number(form.prix))].filter(Boolean).join(" · ")}
              montant={isSaisonnier ? prixNuitee : form.loyer}
              modifierMontant={v => isSaisonnier ? setPrixNuitee(v) : updateField("loyer", v)}
              occupation={isSaisonnier ? { bas: tauxOccBas, moyen: tauxOccMoyen, haut: tauxOccHaut } : undefined}
              modifierOccupation={(cle, v) => ({ bas: setTauxOccBas, moyen: setTauxOccMoyen, haut: setTauxOccHaut })[cle](v)}
              estime={champsEstimes.has("loyer")}
              annonce={!!annonceLue?.loyerMensuel && annonceLue.loyerMensuel === Number(form.loyer)}
              plafond={sliderMax}
              marche={isSaisonnier ? null : fourchetteLoyer(form.villeKey, form.type, Number(form.surface))}
              modifierBien={() => modifierProjet()}
            />
            <MontantsEstimes estimations={estimations} valeurs={form} modifier={updateField}
              tauxNotaire={tauxFrais} loyerAnnuel={resultats?.loyerAnnuel} />
            <button type="button" disabled={!resultats}
              className="block mx-auto w-full max-w-lg rounded-2xl bg-[#B54B1D] hover:bg-[#A94319] py-4 px-6 text-xl font-bold text-white disabled:opacity-45 disabled:cursor-not-allowed"
              onClick={() => { setEtape("analyse"); window.scrollTo({ top: 0 }); }}>
              Voir le rendement
            </button>
          </>
        )}
        <div>
          {showResults && etape !== "montants" && simulation && resultats && (
              <>
              {etape === "bilan" ? (
                <BilanSimulation form={formCalcul} r={resultats} regime={selectedRegime} tauxFrais={tauxFrais}
                  projection={selectedRegime === "reel" ? simulation.reel : simulation.micro}
                  amort={{ part: amortPct, mode: amortMode ?? "ensemble", duree: amortDureeEnsemble,
                    composants, mobilier: amortDureeMobilier, travaux: amortDureeTravaux, notaire: amortDureeNotaire }}
                  saison={resultatsTriple ? {
                    prix: Number(prixNuitee), resultats: resultatsTriple,
                    taux: { bas: tauxOccBas, moyen: tauxOccMoyen, haut: tauxOccHaut },
                  } : undefined}
                  retour={() => { setEtape("analyse"); window.scrollTo({ top: 0 }); }}
                  rapport={redirectToRapport} sauvegarder={() => setShowSauvegarder(true)} />
              ) : etape === "amortissement" ? (
                <ModeAmortissement form={form} r={resultats}
                  mode={amortMode ?? "ensemble"} choisir={setAmortMode}
                  part={amortPct} modifierPart={setAmortPct}
                  duree={amortDureeEnsemble} modifierDuree={setDureeManuelle}
                  automatique={dureeManuelle === null} equilibre={simulation.equilibre} saisonnier={isSaisonnier}
                  composants={composants} modifierComposants={setComposants}
                  autres={[
                    { nom: "Mobilier", montant: Number(form.mobilier), duree: amortDureeMobilier, modifier: setAmortDureeMobilier },
                    { nom: "Travaux", montant: Number(form.travaux), duree: amortDureeTravaux, modifier: setAmortDureeTravaux },
                    { nom: "Frais de notaire", montant: Number(form.notaire), duree: amortDureeNotaire, modifier: setAmortDureeNotaire },
                  ]}
                  retour={() => { setEtape("analyse"); window.scrollTo({ top: 0 }); }}
                  valider={handleAjuster} />
              ) : (
              /* ─── SIMULATION ─── */
              <div className="space-y-5">
                <AnalyseRentabilite r={resultats} choix={selectedRegime}
                  reglages={{
                    montant: isSaisonnier ? prixNuitee : form.loyer,
                    duree: form.duree,
                    modifierMontant: v => isSaisonnier ? setPrixNuitee(v) : updateField("loyer", v),
                    modifierDuree: v => updateField("duree", v),
                  }}
                  saison={resultatsTriple ? {
                    resultats: resultatsTriple, taux: { bas: tauxOccBas, moyen: tauxOccMoyen, haut: tauxOccHaut },
                  } : undefined}
                  retour={() => { setEtape("montants"); window.scrollTo({ top: 0 }); }}
                  choisir={setChoixManuel}>
                  {form.duree >= 2 && <ProjectionCashflow key={form.duree} duree={form.duree}
                    credit={resultats.montantCredit > 0} reel={simulation.reel} micro={simulation.micro} />}
                </AnalyseRentabilite>

                <button type="button"
                  className="block mx-auto w-full max-w-lg rounded-2xl bg-[#B54B1D] hover:bg-[#A94319] py-4 px-6 text-lg font-bold text-white"
                  onClick={() => {
                    setChoixManuel(selectedRegime);
                    if (selectedRegime === "micro") { handleAjuster(); return; }
                    setAmortMode(amortMode ?? "ensemble");
                    setEtape("amortissement");
                    window.scrollTo({ top: 0 });
                  }}>
                  {selectedRegime === "reel" ? "Mode d’amortissement" : "Valider la simulation →"}
                </button>
              </div>
              )}
              </>
          )}
        </div>
      </div>
      {showPayPopup && (
        <PopupPaiementUnite
          onClose={() => setShowPayPopup(false)}
          simulationData={{
            form: formCalcul,
            amortPct,
            amortMode: amortMode ?? "ensemble",
            amortDureeEnsemble,
            amortDureeMobilier,
            amortDureeTravaux,
            amortDureeNotaire,
            composants,
            savedAt: Date.now(),
            isSaisonnier,
            prixNuitee,
            tauxOccBas,
            tauxOccMoyen,
            tauxOccHaut,
            resultatsTriple,
            selectedRegime,
          }}
        />
      )}
      {/* Conserver les saisies si la lecture échoue et que le visiteur colle le texte. */}
      {(showProfil || montrerColler) && (
        <PopupProfilInvestisseur
          key={annonceUrl}
          visible={showProfil}
          lots={lots.map(l => l.annonce)}
          onChoisirLot={i => {
            const lot = lots[i];
            remplirBien(lot.annonce, lot.champs, lot.estimations);
            setLots([]);
            setAnnonceErreur(null);
            setAnnonceContenu("");
            setMontrerColler(false);
          }}
          resume={!annonceEnCours && !lots.length && annonceLue ? {
            prix: annonceLue.prix,
            surface: annonceLue.surface,
            ville: annonceLue.villeLabel,
          } : undefined}
          onValider={validerProfil}
          onFermer={() => {
            // Une fois la lecture terminée, le formulaire reste accessible.
            setShowProfil(false);
            if (lots.length) {
              setLots([]);
              setMontrerColler(true);
              setAnnonceErreur("Copiez uniquement la ligne de votre logement et sa ville.");
            } else if (lecture.current) {
              lecture.current.abort();
              lecture.current = null;
              setAnnonceEnCours(false);
            } else if (annonceLue) {
              setVueSaisie("formulaire");
              modifierProjet();
            }
          }}
        />
      )}
      {showEstimees && (
        <PopupDonneesEstimees
          estimations={estimationsActives}
          simulationDisponible={!!resultats}
          onFermer={() => setShowEstimees(false)}
          onVerifier={() => {
            setShowEstimees(false);
            setShowAutresCharges(true);
            modifierProjet("legende-estimations");
          }}
        />
      )}
      {showSimLimite && (
        <PopupSimLimite
          isSignedIn={!!isSignedIn}
          onClose={() => setShowSimLimite(false)}
          onAccountBonus={() => {
            // Pose un flag : le bonus sera appliqué quand isSignedIn passe à true
            localStorage.setItem("lmnp_bonus_pending", "1");
            setShowSimLimite(false);
          }}
        />
      )}
      {showAmortLimite && <PopupAmortLimite onClose={() => setShowAmortLimite(false)} />}
      {showSauvegarder && (
        <PopupSauvegarder
          isSignedIn={!!isSignedIn}
          plan={(currentPlan || "free") as Plan}
          userId={user?.id}
          simulationData={{ form: formCalcul, amortPct, amortMode, amortAuto: dureeManuelle === null, amortDureeEnsemble, amortDureeMobilier, amortDureeTravaux, amortDureeNotaire, composants, savedAt: Date.now(), isSaisonnier, prixNuitee, tauxOccBas, tauxOccMoyen, tauxOccHaut, resultatsTriple, resultats, selectedRegime }}
          onClose={() => setShowSauvegarder(false)}
          onSaved={() => setShowSauvegarder(false)}
        />
      )}
      {showPDFStarter && (
        <PopupPDFStarter
          weekCount={pdfWeekCount}
          onClose={() => setShowPDFStarter(false)}
          onGenerate={() => {
            incrementPdfWeekCount();
            setShowPDFStarter(false);
            redirectToRapport();
          }}
          onPayUnit={() => setShowPayPopup(true)}
        />
      )}
    </section>
  );
}
