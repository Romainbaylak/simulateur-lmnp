"use client";

import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import {
  type ProfilInvestisseur, PROFIL_DEFAUT,
  lireProfilLocal, sauvegarderProfil, chargerProfilCompte,
} from "@/lib/profilInvestisseur";

type TMI = 0 | 11 | 30 | 41 | 45;

interface Props {
  /** Résumé du bien repris de l'annonce, affiché en tête du popup. */
  resume?: { titre?: string; prix?: number; surface?: number; loyer?: string; loyerEstime?: boolean; ville?: string; source?: string };
  onValider: (p: ProfilInvestisseur, simuler: boolean) => void;
  onFermer: () => void;
}

const CHAMP = "w-full px-3 py-2.5 text-sm rounded-md text-[#1A1612] placeholder-[rgba(26,22,18,0.35)] focus:outline-none focus:ring-1 focus:ring-[#C95B2A]";
const CHAMP_STYLE = { background: "#F5F0E8", border: "0.5px solid rgba(26,22,18,0.12)" };
const ETIQ = "block text-[11px] font-medium uppercase tracking-[0.14em] text-[rgba(26,22,18,0.45)] mb-1.5";

const fEuro = (v: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);

export default function PopupProfilInvestisseur({ resume, onValider, onFermer }: Props) {
  const { user, isSignedIn } = useUser();
  const [p, setP] = useState<ProfilInvestisseur>(() => lireProfilLocal() ?? PROFIL_DEFAUT);
  const [prerempli, setPrerempli] = useState(() => lireProfilLocal() != null);
  const [email, setEmail] = useState("");
  const [veutSauver, setVeutSauver] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const [enCours, setEnCours] = useState(false);

  // Le profil du compte prime sur la copie locale
  useEffect(() => {
    if (!isSignedIn || !user?.id) return;
    let vivant = true;
    chargerProfilCompte(user.id).then(compte => {
      if (vivant && compte) { setP(compte); setPrerempli(true); }
    });
    return () => { vivant = false; };
  }, [isSignedIn, user?.id]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onFermer]);

  const maj = <K extends keyof ProfilInvestisseur>(k: K, v: ProfilInvestisseur[K]) =>
    setP(prev => ({ ...prev, [k]: v }));

  const emailValide = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const enregistrer = async () => {
    setEnCours(true);
    const aSauver: ProfilInvestisseur = { ...p, email: isSignedIn ? undefined : (emailValide ? email.trim() : undefined) };
    await sauvegarderProfil(aSauver, isSignedIn ? user?.id : undefined);
    setEnCours(false);
    setEnregistre(true);
    setVeutSauver(false);
  };

  const valider = async (simuler: boolean) => {
    if (veutSauver) await enregistrer();
    onValider(p, simuler);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-4 py-6 overflow-y-auto"
      style={{ background: "rgba(26,22,18,0.55)", backdropFilter: "blur(2px)" }}
      onClick={e => { if (e.target === e.currentTarget) onFermer(); }}>

      <div className="relative w-full max-w-lg rounded-2xl my-auto"
        style={{ background: "#F5F0E8", boxShadow: "0 24px 60px rgba(26,22,18,0.22)", border: "0.5px solid rgba(26,22,18,0.1)" }}>

        <button onClick={onFermer}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full transition-opacity hover:opacity-70 z-10"
          style={{ background: "rgba(26,22,18,0.08)", color: "#1A1612", fontSize: 16 }}>×</button>

        <div className="p-6 md:p-8">
          {/* En-tête */}
          <div className="mb-5 pr-8">
            <h2 className="font-bold" style={{ fontSize: 21, color: "#4E1F12", letterSpacing: "-0.02em", lineHeight: 1.2 }}>
              Votre situation
            </h2>
            <p className="text-[13px] mt-1.5" style={{ color: "rgba(26,22,18,0.55)", lineHeight: 1.55 }}>
              Vérifiez les données du bien et complétez votre financement.
            </p>
          </div>

          {/* Rappel du bien lu dans l'annonce */}
          {resume && (resume.prix || resume.titre) && (
            <div className="rounded-xl px-4 py-3 mb-5" style={{ background: "rgba(26,122,82,0.07)", border: "1px solid rgba(26,122,82,0.22)" }}>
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
                      resume.loyer && (resume.loyerEstime ? "Loyer estimé " : "Loyer ") + fEuro(Number(resume.loyer)) + "/mois",
                    ].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
            </div>
          )}

          {prerempli && !enregistre && (
            <div className="rounded-lg px-3 py-2 mb-4 text-[12px]"
              style={{ background: "rgba(201,91,42,0.08)", border: "1px solid rgba(201,91,42,0.22)", color: "#8A3D18" }}>
              Pré-rempli avec votre profil enregistré. Modifiez ce qui a changé.
            </div>
          )}

          {/* Financement */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={ETIQ}>Apport (€)</label>
                <input type="number" value={p.apport}
                  onChange={e => maj("apport", e.target.value)}
                  placeholder="0" className={CHAMP} style={CHAMP_STYLE} />
              </div>
              <div>
                <label className={ETIQ}>Durée du prêt</label>
                <select value={p.duree} onChange={e => maj("duree", parseInt(e.target.value, 10))}
                  className={CHAMP} style={{ ...CHAMP_STYLE, appearance: "none" }}>
                  {[10, 15, 20, 25, 30].map(d => <option key={d} value={d}>{d} ans</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={ETIQ}>Taux du prêt (%)</label>
                <input type="number" step="0.01" value={p.taux}
                  onChange={e => maj("taux", e.target.value)}
                  placeholder="3.5" className={CHAMP} style={CHAMP_STYLE} />
              </div>
              <div>
                <label className={ETIQ}>Assurance prêt (%)</label>
                <input type="number" step="0.01" value={p.assuranceEmprunteur}
                  onChange={e => maj("assuranceEmprunteur", e.target.value)}
                  placeholder="0.25" className={CHAMP} style={CHAMP_STYLE} />
              </div>
            </div>

            {/* Tranche d'imposition */}
            <div>
              <label className={ETIQ}>Tranche marginale d&apos;imposition</label>
              <div className="flex rounded-md overflow-hidden" style={{ border: "0.5px solid rgba(26,22,18,0.12)" }}>
                {([0, 11, 30, 41, 45] as TMI[]).map(t => (
                  <button key={t} type="button" onClick={() => maj("tmi", t)}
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
              <label className={ETIQ}>Gestion locative (% des loyers)</label>
              <input type="number" step="0.5" value={p.gestionLocativePct}
                onChange={e => maj("gestionLocativePct", e.target.value)}
                placeholder="0 si vous gérez vous-même" className={CHAMP} style={CHAMP_STYLE} />
            </div>
          </div>

          {/* Sauvegarde du profil */}
          <div className="mt-5 rounded-xl px-4 py-3.5" style={{ background: "#EDE7DC", border: "0.5px solid rgba(26,22,18,0.1)" }}>
            {enregistre ? (
              <div className="flex items-center gap-2.5 text-[13px] font-semibold" style={{ color: "#1A7A52" }}>
                <span>✓</span>
                <span>Profil enregistré. Il sera pré-rempli à vos prochaines recherches.</span>
              </div>
            ) : (
              <>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <span className="w-4 h-4 mt-0.5 rounded flex-shrink-0 flex items-center justify-center"
                    style={{ background: veutSauver ? "#1A7A52" : "transparent", border: veutSauver ? "none" : "1.5px solid rgba(26,22,18,0.3)" }}>
                    {veutSauver && <span className="text-white text-[10px] leading-none font-bold">✓</span>}
                  </span>
                  <input type="checkbox" checked={veutSauver} onChange={e => setVeutSauver(e.target.checked)} className="sr-only" />
                  <span className="text-[13px]" style={{ color: "rgba(26,22,18,0.78)", lineHeight: 1.5 }}>
                    <strong style={{ color: "#1A1612" }}>Sauvegarder ma situation</strong> pour la retrouver pré-remplie à chaque nouvelle annonce.
                  </span>
                </label>

                {veutSauver && !isSignedIn && (
                  <div className="mt-3 pl-6.5">
                    <label className={ETIQ}>Votre email</label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder="vous@exemple.fr" className={CHAMP} style={CHAMP_STYLE} />
                    <p className="text-[11px] mt-1.5" style={{ color: "rgba(26,22,18,0.45)", lineHeight: 1.5 }}>
                      Sans compte, votre profil reste sur cet appareil. Avec un email, vous le retrouverez en créant votre compte.
                    </p>
                  </div>
                )}

                {veutSauver && isSignedIn && (
                  <p className="text-[11px] mt-2 pl-6.5" style={{ color: "rgba(26,22,18,0.45)", lineHeight: 1.5 }}>
                    Enregistré sur votre compte — modifiable depuis votre profil.
                  </p>
                )}

                {veutSauver && (
                  <button type="button" onClick={enregistrer} disabled={enCours}
                    className="mt-3 w-full py-2.5 rounded-lg text-[13px] font-bold transition-opacity hover:opacity-[0.88]"
                    style={{ background: "#1A4A35", color: "#F5F0E8", border: "none", cursor: enCours ? "wait" : "pointer" }}>
                    {enCours ? "Enregistrement…" : "Sauvegarder maintenant"}
                  </button>
                )}
              </>
            )}
          </div>

          <button type="button" onClick={() => valider(false)} disabled={enCours} className="mt-4 w-full text-sm font-semibold underline text-[#4E1F12]">
            Vérifier le formulaire prérempli
          </button>
          {/* Validation */}
          <button type="button" onClick={() => valider(true)} disabled={enCours}
            className="mt-5 w-full py-4 rounded-xl text-base font-semibold transition-opacity hover:opacity-[0.88]"
            style={{ background: "#C95B2A", color: "#F5F0E8", border: "none", cursor: "pointer", letterSpacing: "0.01em" }}>
            Lancer la simulation →
          </button>
        </div>
      </div>
    </div>
  );
}
