"use client";

import ChampNombre from "@/components/ChampNombre";
import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import {
  type ProfilInvestisseur, PROFIL_DEFAUT,
  sauvegarderProfil, chargerProfilCompte, effacerProfilCompte,
} from "@/lib/profilInvestisseur";

type TMI = 0 | 11 | 30 | 41 | 45;

const CHAMP = "w-full px-3 py-2.5 text-sm rounded-md text-[#1A1612] placeholder-[rgba(26,22,18,0.35)] focus:outline-none focus:ring-1 focus:ring-[#C95B2A]";
const CHAMP_STYLE = { background: "#F5F0E8", border: "0.5px solid rgba(26,22,18,0.12)" };
const ETIQ = "block text-[11px] font-medium uppercase tracking-[0.14em] text-[rgba(26,22,18,0.45)] mb-1.5";

export default function ProfilInvestisseurSection() {
  const { user, isSignedIn, isLoaded } = useUser();
  const [p, setP] = useState<ProfilInvestisseur>(PROFIL_DEFAUT);
  const [existe, setExiste] = useState(false);
  const [etat, setEtat] = useState<"repos" | "envoi" | "ok" | "erreur">("repos");

  const adresse = user?.primaryEmailAddress;
  const emailVerifie = adresse?.verification.status === "verified" ? adresse.emailAddress : undefined;
  useEffect(() => {
    if (!user?.id) return;
    let vivant = true;
    chargerProfilCompte(emailVerifie).then(compte => {
      if (vivant && compte) { setP(compte); setExiste(true); }
    });
    return () => { vivant = false; };
  }, [user?.id, emailVerifie]);

  const maj = <K extends keyof ProfilInvestisseur>(k: K, v: ProfilInvestisseur[K]) => {
    setP(prev => ({ ...prev, [k]: v }));
    setEtat("repos");
  };

  const enregistrer = async () => {
    setEtat("envoi");
    if (!user || !await sauvegarderProfil(p, user.id)) return setEtat("erreur");
    setExiste(true);
    setEtat("ok");
  };

  const effacer = async () => {
    setEtat("envoi");
    if (!user || !await effacerProfilCompte(emailVerifie)) return setEtat("erreur");
    setP(PROFIL_DEFAUT);
    setExiste(false);
    setEtat("repos");
  };

  return (
    <div className="rounded-2xl p-6 md:p-8 text-left" style={{ background: "#EDE7DC", border: "0.5px solid rgba(26,22,18,0.08)" }}>
      <div className="mb-5">
        <h2 className="font-bold" style={{ fontSize: 20, color: "#4E1F12", letterSpacing: "-0.02em" }}>
          Mon profil investisseur
        </h2>
        <p className="text-[13.5px] mt-1.5" style={{ color: "rgba(26,22,18,0.55)", lineHeight: 1.6 }}>
          Ces informations vous suivent d&apos;une annonce à l&apos;autre : elles pré-remplissent la simulation
          dès que vous collez un nouveau lien.
        </p>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={ETIQ}>Apport (€)</label>
            <ChampNombre value={p.apport} onValueChange={v => maj("apport", v)}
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={ETIQ}>Taux du prêt (%)</label>
            <input type="number" step="0.01" value={p.taux} onChange={e => maj("taux", e.target.value)}
              placeholder="3.5" className={CHAMP} style={CHAMP_STYLE} />
          </div>
          <div>
            <label className={ETIQ}>Assurance prêt (%)</label>
            <input type="number" step="0.01" value={p.assuranceEmprunteur}
              onChange={e => maj("assuranceEmprunteur", e.target.value)}
              placeholder="0.25" className={CHAMP} style={CHAMP_STYLE} />
          </div>
        </div>

        <div>
          <label className={ETIQ}>Tranche marginale d&apos;imposition</label>
          <div className="flex rounded-md overflow-hidden" style={{ border: "0.5px solid rgba(26,22,18,0.12)" }}>
            {([0, 11, 30, 41, 45] as TMI[]).map(t => (
              <button key={t} type="button" onClick={() => maj("tmi", t)}
                className="flex-1 py-2.5 text-xs font-medium transition-colors"
                style={{
                  background: p.tmi === t ? "#1A1612" : "#F5F0E8",
                  color: p.tmi === t ? "#F5F0E8" : "rgba(26,22,18,0.55)",
                  border: "none", cursor: "pointer",
                }}>
                {t}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={ETIQ}>Gestion locative (% des loyers)</label>
          <input type="number" step="0.5" value={p.gestionLocativePct}
            onChange={e => maj("gestionLocativePct", e.target.value)}
            placeholder="0 si vous gérez vous-même" className={CHAMP} style={CHAMP_STYLE} />
        </div>

        {isLoaded && !isSignedIn && (
          <p className="text-[12px] rounded-lg px-3 py-2.5"
            style={{ background: "rgba(201,91,42,0.07)", border: "1px solid rgba(201,91,42,0.2)", color: "rgba(26,22,18,0.7)", lineHeight: 1.55 }}>
            Vous n&apos;êtes pas connecté : ce profil reste sur cet appareil. Créez un compte pour le retrouver partout.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-6">
        <button type="button" onClick={enregistrer} disabled={etat === "envoi"}
          className="px-6 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-[0.88]"
          style={{ background: "#C95B2A", color: "#F5F0E8", border: "none", cursor: etat === "envoi" ? "wait" : "pointer" }}>
          {etat === "envoi" ? "Enregistrement…" : "Enregistrer mon profil"}
        </button>
        {existe && (
          <button type="button" onClick={effacer} disabled={etat === "envoi"}
            className="px-5 py-3 rounded-xl text-sm font-medium transition-opacity hover:opacity-[0.88]"
            style={{ background: "transparent", color: "rgba(26,22,18,0.5)", border: "0.5px solid rgba(26,22,18,0.18)", cursor: "pointer" }}>
            Supprimer
          </button>
        )}
        {etat === "erreur" && <span role="alert" className="text-sm text-[#8A2E20]">Modification non enregistrée. Réessayez.</span>}
        {etat === "ok" && (
          <span className="text-[13px] font-semibold" style={{ color: "#1A7A52" }}>✓ Profil enregistré</span>
        )}
      </div>
    </div>
  );
}
