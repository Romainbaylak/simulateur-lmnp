"use client";

import { useEffect, useRef, useState } from "react";
import FenetreSimulation from "./FenetreSimulation";
import { useUser } from "@clerk/nextjs";
import {
  type ProfilInvestisseur, PROFIL_DEFAUT,
  lireProfilLocal, sauvegarderProfil, chargerProfilCompte,
} from "@/lib/profilInvestisseur";

type TMI = 0 | 11 | 30 | 41 | 45;

interface Props {
  /** Résumé du bien repris de l'annonce, affiché en tête du popup. */
  resume?: { titre?: string; prix?: number; surface?: number; loyer?: string; loyerEstime?: boolean; ville?: string; source?: string; sourceWeb?: string };
  onValider: (p: ProfilInvestisseur, simuler: boolean, loyer: string) => void;
  onFermer: () => void;
}

const CHAMP = "w-full px-3 py-2.5 text-sm rounded-md text-[#1A1612] placeholder-[rgba(26,22,18,0.35)] focus:outline-none focus:ring-1 focus:ring-[#C95B2A]";
const CHAMP_STYLE = { background: "#F5F0E8", border: "0.5px solid rgba(26,22,18,0.12)" };
const ETIQ = "block text-[13px] font-medium text-[#593827] mb-1";

const fEuro = (v: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);

export default function PopupProfilInvestisseur({ resume, onValider, onFermer }: Props) {
  const { user, isSignedIn } = useUser();
  const [p, setP] = useState<ProfilInvestisseur>(() => (!isSignedIn && lireProfilLocal()) || PROFIL_DEFAUT);
  const [email, setEmail] = useState(p.email ?? "");
  const [loyer, setLoyer] = useState(resume?.loyer ?? "");
  const [etat, setEtat] = useState<"repos" | "envoi" | "ok" | "erreur">("repos");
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

  const enregistrer = async () => {
    modifie.current = true;
    setEtat("envoi");
    const ok = await sauvegarderProfil({ ...p, email: isSignedIn ? undefined : email.trim() || undefined }, user?.id);
    setEtat(ok ? "ok" : "erreur");
  };

  return (
    <FenetreSimulation titreId="titre-profil" onFermer={onFermer}>
        <div className="p-5 md:p-7">
          <h2 id="titre-profil" className="text-[22px] font-semibold tracking-tight text-[#4E1F12] mb-4">Votre situation</h2>

          {/* Rappel du bien lu dans l'annonce */}
          {resume && (resume.prix || resume.titre) && (
            <div className="rounded-xl px-4 py-3 mb-4" style={{ background: "rgba(26,122,82,0.07)", border: "1px solid rgba(26,122,82,0.22)" }}>
              <div className="flex items-start gap-2.5">
                <span className="flex-shrink-0 text-[13px] mt-0.5" style={{ color: "#1A7A52" }}>✓</span>
                <div className="min-w-0">
                  <div className="text-[12px] font-bold" style={{ color: "#1A7A52" }}>
                    Annonce importée{resume.source ? ` · ${resume.source}` : ""}
                  </div>
                  <div className="text-[13px] mt-0.5" style={{ color: "rgba(26,22,18,0.75)", lineHeight: 1.5 }}>
                    {[
                      resume.prix ? fEuro(resume.prix) : null,
                      resume.surface ? `${resume.surface} m²` : null,
                      resume.ville || null,

                    ].filter(Boolean).join(" · ")}
                  </div>
                  {resume.loyer && <p className={`text-[13px] ${resume.loyerEstime ? "text-[#215887] font-semibold" : ""}`}>
                    {resume.loyerEstime ? "Loyer estimé" : "Loyer"} {fEuro(Number(resume.loyer))}/mois
                  </p>}
                  {resume.sourceWeb && <a className="text-xs underline underline-offset-2" href={resume.sourceWeb} target="_blank" rel="noopener noreferrer">
                    Vérifier l’annonce {resume.source} retrouvée par OpenAI
                  </a>}
                </div>
              </div>
            </div>
          )}

          {!resume?.loyer && (
            <label className="block mb-3">
              <span className={ETIQ}>Loyer mensuel hors charges (€)</span>
              <input type="number" min="1" value={loyer} onChange={e => setLoyer(e.target.value)}
                placeholder="À compléter pour lancer la simulation" className={CHAMP} style={CHAMP_STYLE} />
            </label>
          )}

          <form onSubmit={e => { e.preventDefault(); enregistrer(); }}>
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

            {/* Gestion locative */}
            <div>
              <label htmlFor="profil-gestionLocativePct" className={ETIQ}>Gestion locative (% des loyers)</label>
              <input type="number" step="0.5" id="profil-gestionLocativePct" min="0" value={p.gestionLocativePct}
                onChange={e => maj("gestionLocativePct", e.target.value)}
                placeholder="0 si vous gérez vous-même" className={CHAMP} style={CHAMP_STYLE} />
            </div>
            <div className="border-t border-[#4E1F12]/15 pt-3">
              <div className="flex items-center gap-2 flex-wrap">
                {!isSignedIn && (
                  <input type="email" aria-label="Votre e-mail (facultatif)" autoComplete="email" value={email}
                    onChange={e => { setEmail(e.target.value); setEtat("repos"); }}
                    placeholder="E-mail (facultatif)" className={CHAMP + " flex-1 min-w-[145px]"} style={CHAMP_STYLE} />
                )}
                <button type="submit" className="py-2.5 px-4 rounded-lg text-sm font-semibold text-[#4E1F12] border border-[#4E1F12]/40 hover:bg-[#EDE7DC]">
                  {enCours ? "Enregistrement…" : "Sauvegarder"}
                </button>
              </div>
              {etat === "erreur" ? (
                <p className="text-sm mt-2 text-[#8A2E20]" role="alert">Échec de la sauvegarde. Réessayez ou lancez la simulation sans sauvegarder.</p>
              ) : (
                <p role="status" className="mt-1.5 text-xs text-[#605148]">
                  {etat === "ok" && <strong className="text-[#1A704D]">Situation enregistrée. </strong>}
                  {isSignedIn ? <a href="/account" target="_blank" rel="noopener noreferrer" className="underline">Mon profil investisseur</a>
                    : "Sans compte, la sauvegarde reste dans ce navigateur."}
                </p>
              )}
            </div>
          </fieldset>
          </form>

          <button type="button" onClick={() => onValider(p, true, loyer)} disabled={enCours || !(Number(loyer) > 0)}
            className="mt-4 w-full py-3.5 rounded-xl text-base font-semibold bg-[#C25424] text-white hover:bg-[#A94319] disabled:opacity-50">
            Lancer la simulation →
          </button>
          <button type="button" onClick={() => onValider(p, false, loyer)} disabled={enCours} className="mt-3 w-full text-sm font-medium underline underline-offset-2 text-[#4E1F12]">
            Vérifier le formulaire prérempli
          </button>
        </div>
    </FenetreSimulation>
  );
}
