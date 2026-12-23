"use client";

import { useEffect, useRef, useState } from "react";
import FenetreSimulation from "./FenetreSimulation";
import { useUser } from "@clerk/nextjs";
import {
  type ProfilInvestisseur, PROFIL_DEFAUT,
  lireProfilLocal, sauvegarderProfil, chargerProfilCompte,
} from "@/lib/profilInvestisseur";

import type { AnnonceExtraite } from "@/lib/estimations";

type TMI = 0 | 11 | 30 | 41 | 45;

interface Props {
  /** Résumé du bien repris de l'annonce, affiché en tête du popup. */
  resume?: { titre?: string; prix?: number; surface?: number; ville?: string; source?: string; sourceWeb?: string; luLe?: number };
  lots: AnnonceExtraite[];
  onChoisirLot: (index: number) => void;
  visible: boolean;
  onValider: (p: ProfilInvestisseur, simuler: boolean, saisonnier: boolean) => void;
  onFermer: () => void;
}

const CHAMP = "w-full px-3 py-2.5 text-sm rounded-md text-[#1A1612] placeholder-[rgba(26,22,18,0.35)] focus:outline-none focus:ring-1 focus:ring-[#C95B2A]";
const CHAMP_STYLE = { background: "#F5F0E8", border: "0.5px solid rgba(26,22,18,0.12)" };
const ETIQ = "block text-[13px] font-medium text-[#593827] mb-1";

const fEuro = (v: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);

export default function PopupProfilInvestisseur({ resume, lots, onChoisirLot, visible, onValider, onFermer }: Props) {
  const { user, isSignedIn } = useUser();
  const [p, setP] = useState<ProfilInvestisseur>(() => (!isSignedIn && lireProfilLocal()) || PROFIL_DEFAUT);
  const [email, setEmail] = useState(p.email ?? "");
  const [saisonnier, setSaisonnier] = useState<boolean | null>(null);
  const [proposerSauvegarde, setProposerSauvegarde] = useState(false);
  const [etat, setEtat] = useState<"repos" | "envoi" | "erreur">("repos");
  const modifie = useRef(false);
  const enCours = etat === "envoi";
  const adresse = user?.primaryEmailAddress;
  const emailVerifie = adresse?.verification.status === "verified" ? adresse.emailAddress : undefined;

  useEffect(() => {
    if (!user?.id) return;
    let actif = true;
    chargerProfilCompte(emailVerifie).then(compte => {
      if (actif && !modifie.current) setP(compte ?? PROFIL_DEFAUT);
    });
    return () => { actif = false; };
  }, [user?.id, emailVerifie]);

  const maj = <K extends keyof ProfilInvestisseur>(k: K, v: ProfilInvestisseur[K]) => {
    modifie.current = true;
    setEtat("repos");
    setP(prev => ({ ...prev, [k]: v }));
  };

  const enregistrer = async (courte: boolean) => {
    modifie.current = true;
    setEtat("envoi");
    const ok = await sauvegarderProfil({ ...p, email: isSignedIn ? undefined : email.trim() || undefined }, user?.id);
    if (ok) onValider(p, true, courte);
    else setEtat("erreur");
  };

  if (!visible) return null;
  const bien = resume && [
    resume.ville, resume.surface && `${resume.surface.toLocaleString("fr-FR")} m²`,
    resume.prix && fEuro(resume.prix),
  ].filter(Boolean).join(" · ");

  const luLe = resume?.luLe ?? lots[0]?.luLe;
  const dateLecture = luLe && new Date(luLe).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
  if (proposerSauvegarde && saisonnier !== null) {
    const retour = () => {
      if (enCours) return;
      setEtat("repos");
      setProposerSauvegarde(false);
    };
    return (
      <FenetreSimulation key="sauvegarde" titreId="titre-sauvegarde" onFermer={retour}>
        <div className="p-6 sm:p-8 text-[#4E1F12]">
          <button type="button" className="text-sm font-medium text-[#93411F] mb-4 hover:underline" disabled={enCours} onClick={retour}>
            ← Votre situation
          </button>
          <h2 id="titre-sauvegarde" className="text-2xl font-semibold tracking-tight">Sauvegarder votre profil ?</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#68584D]">
            Retrouvez votre financement et votre tranche d’imposition préremplis lors de vos prochaines simulations.
          </p>
          <form onSubmit={e => { e.preventDefault(); if (!enCours) void enregistrer(saisonnier); }}>
            <div className="mt-5 rounded-2xl bg-[#E1ECE3] border border-[#206646]/20 px-4 py-4 text-[#194932]">
              {isSignedIn ? (
                <p className="text-sm">Ces informations seront disponibles dans votre profil investisseur.</p>
              ) : (
                <>
                  <label htmlFor="profil-email" className="block text-sm font-medium mb-2">Votre e-mail (facultatif)</label>
                  <input id="profil-email" type="email" autoComplete="email" disabled={enCours} value={email}
                    onChange={e => { setEmail(e.target.value); setEtat("repos"); }}
                    className={CHAMP + " border border-[#206646]/20 bg-white"} />
                  <p className="text-xs mt-2">Sans compte, la sauvegarde reste dans ce navigateur.</p>
                </>
              )}
              {etat === "erreur" && <p className="text-sm mt-2 text-[#8A2E20]" role="alert">
                La sauvegarde a échoué. Réessayez ou continuez sans sauvegarder.
              </p>}
              <button type="submit" disabled={enCours}
                className="mt-4 w-full py-3 rounded-xl font-semibold text-white bg-[#1A6246] hover:bg-[#154B36] disabled:opacity-60">
                {enCours ? "Sauvegarde en cours…" : "Sauvegarder et continuer"}
              </button>
            </div>
            <button type="button" disabled={enCours} onClick={() => onValider(p, true, saisonnier)}
              className="mt-4 w-full py-3.5 rounded-xl font-semibold border-2 border-[#A94319] bg-[#FFFCF7] text-[#913B18] hover:bg-[#FAE6D8] disabled:opacity-60">
              Continuer sans sauvegarder
            </button>
          </form>
        </div>
      </FenetreSimulation>
    );
  }
  return (
    <FenetreSimulation titreId="titre-profil" onFermer={onFermer}>
      {saisonnier === null ? (
        <div className="p-6 sm:p-8 text-[#4E1F12]">
          <h2 id="titre-profil" className="text-2xl font-semibold tracking-tight pr-6">Quel type de location&nbsp;?</h2>
          <div className="grid gap-3 mt-5">
            {[false, true].map(courte => (
              <button key={String(courte)} type="button" onClick={() => setSaisonnier(courte)}
                className="group flex items-center gap-3 sm:gap-4 text-left bg-[#FFFCF7] p-4 rounded-2xl border border-[#4E1F12]/15 hover:border-[#C95B2A] focus-visible:outline-[#C95B2A] transition-colors">
                <span className="grid place-items-center shrink-0 rounded-xl w-11 h-11 bg-[#FAE6D8] text-[#A74318] group-hover:bg-[#C25424] group-hover:text-white transition-colors">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {courte ? <path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5" />
                      : <path d="m2 11 10-8 10 8M5 9v11h5v-7h4v7h5V9" />}
                  </svg>
                </span>
                <span className="flex-1 font-semibold text-base sm:text-lg">{courte ? "Location saisonnière" : "Location longue durée"}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
              </button>
            ))}
          </div>
          <p role="status" className="text-sm text-[#706055] text-center mt-5">{lots.length ? "Choisissez ensuite votre logement dans le programme." : resume ? bien : "Lecture de l’annonce…"}</p>
        </div>
      ) : (
        <div className="p-5 md:p-7">
          <button type="button" disabled={enCours} onClick={() => setSaisonnier(null)}
            className="text-sm text-[#93411F] font-medium mb-3 hover:underline">
            ← {saisonnier ? "Location saisonnière" : "Location longue durée"}
          </button>
          <h2 id="titre-profil" className="text-2xl font-semibold tracking-tight text-[#4E1F12]">Votre situation</h2>
          {lots.length ? (
            <div className="my-4 rounded-xl bg-[#FAE6D8] p-3 text-sm text-[#4E1F12]">
              <label htmlFor="lot-programme" className="block font-semibold mb-2">Quel logement avez-vous choisi ?</label>
              <select id="lot-programme" className={CHAMP + " bg-white"} defaultValue=""
                onChange={e => onChoisirLot(Number(e.target.value))}>
                <option value="" disabled>Choisir parmi les lots retrouvés</option>
                {lots.map((a, i) => <option key={i} value={i}>
                  {a.pieces === 1 ? "Studio" : a.pieces + " pièces"} · {a.surface?.toLocaleString("fr-FR")} m² · {fEuro(a.prix!)}
                </option>)}
              </select>
              <p className="text-xs mt-2">{dateLecture && <>Grille consultée le {dateLecture}. </>}Les surfaces peuvent être arrondies. Vérifiez le prix et la surface du lot.</p>
              <button type="button" onClick={onFermer} className="underline mt-2">Mon logement manque, coller son descriptif</button>
            </div>
          ) : <div role="status" className="text-sm text-[#68584D] mt-1 mb-5">
            {resume ? bien : "Lecture de l’annonce…"}
            {dateLecture && <p className="text-xs mt-1">Fiche consultée le {dateLecture}. Vérifiez que le prix est toujours à jour.</p>}
            {resume?.sourceWeb && <a className="block w-fit mt-1 text-xs underline underline-offset-2" href={resume.sourceWeb} target="_blank" rel="noopener noreferrer">
              Vérifier l’annonce {resume.source} retrouvée par OpenAI
            </a>}
          </div>}

          <form onSubmit={e => {
            e.preventDefault();
            if (!resume || enCours) return;
            modifie.current = true;
            setProposerSauvegarde(true);
          }}>
          <fieldset disabled={enCours} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="profil-apport" className={ETIQ}>Apport (€)</label>
                <input type="number" id="profil-apport" min="0" value={p.apport}
                  onChange={e => maj("apport", e.target.value)}
                  placeholder="0" className={CHAMP} style={CHAMP_STYLE} />
              </div>
              <div>
                <label htmlFor="profil-duree" className={ETIQ}>Durée du prêt</label>
                <select id="profil-duree" value={p.duree} onChange={e => maj("duree", parseInt(e.target.value, 10))}
                  className={CHAMP} style={{ ...CHAMP_STYLE, appearance: "none" }}>
                  {[10, 15, 20, 25, 30].map(d => <option key={d} value={d}>{d} ans</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="profil-taux" className={ETIQ}>Taux du prêt (%)</label>
                <input type="number" step="0.01" id="profil-taux" min="0" value={p.taux}
                  onChange={e => maj("taux", e.target.value)}
                  placeholder="3.5" className={CHAMP} style={CHAMP_STYLE} />
              </div>
              <div>
                <label htmlFor="profil-assuranceEmprunteur" className={ETIQ}>Assurance prêt (%)</label>
                <input type="number" step="0.01" id="profil-assuranceEmprunteur" min="0" value={p.assuranceEmprunteur}
                  onChange={e => maj("assuranceEmprunteur", e.target.value)}
                  placeholder="0.25" className={CHAMP} style={CHAMP_STYLE} />
              </div>
            </div>

            {/* Tranche d'imposition */}
            <div>
              <label className={ETIQ}>Tranche marginale d&apos;imposition</label>
              <div className="flex rounded-md overflow-hidden" style={{ border: "0.5px solid rgba(26,22,18,0.12)" }}>
                {([0, 11, 30, 41, 45] as TMI[]).map(t => (
                  <button key={t} type="button" aria-pressed={p.tmi === t} onClick={() => maj("tmi", t)}
                    className="flex-1 py-2.5 text-xs font-medium transition-colors"
                    style={{
                      background: p.tmi === t ? "#1A1612" : "#F5F0E8",
                      color: p.tmi === t ? "#F5F0E8" : "rgba(26,22,18,0.55)",
                      cursor: "pointer", border: "none",
                    }}>
                    {t}%
                  </button>
                ))}
              </div>
            </div>

          </fieldset>
          <button type="submit" disabled={enCours || !resume}
            className="mt-5 w-full py-3.5 rounded-xl text-base font-semibold bg-[#C25424] text-white hover:bg-[#A94319] disabled:opacity-50">
            {lots.length ? "Choisissez votre logement" : resume ? "Continuer →" : "Lecture en cours…"}
          </button>
          </form>
          <button type="button" onClick={() => onValider(p, false, saisonnier)} disabled={enCours || !resume} className="mt-3 w-full text-sm font-medium underline underline-offset-2 text-[#4E1F12]">
            Vérifier le formulaire prérempli
          </button>
        </div>
      )}
    </FenetreSimulation>
  );
}
