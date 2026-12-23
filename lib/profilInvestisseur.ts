// Profil investisseur : les informations personnelles du client, qui ne
// dépendent pas du bien simulé (apport, financement, fiscalité). Elles sont
// conservées localement, et sur son compte lorsqu'il est connecté, pour que
// le formulaire soit déjà rempli lors des recherches suivantes.

export interface ProfilInvestisseur {
  apport: string;
  duree: number;
  taux: string;
  assuranceEmprunteur: string;
  tmi: 0 | 11 | 30 | 41 | 45;
  gestionLocativePct: string;
  email?: string;
  majLe?: number;
}

export const PROFIL_DEFAUT: ProfilInvestisseur = {
  apport: "0",
  duree: 20,
  taux: "3.5",
  assuranceEmprunteur: "0.25",
  tmi: 30,
  gestionLocativePct: "",
};

const CLE = "lmnp_profil_investisseur";

export function lireProfilLocal(): ProfilInvestisseur | null {
  if (typeof window === "undefined") return null;
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const p = JSON.parse(brut) as Partial<ProfilInvestisseur>;
    return { ...PROFIL_DEFAUT, ...p };
  } catch { return null; }
}

/** Sans compte, le profil est disponible dans ce navigateur uniquement. */
export async function sauvegarderProfil(p: ProfilInvestisseur, userId?: string): Promise<boolean> {
  try {
    if (!userId) {
      localStorage.setItem(CLE, JSON.stringify({ ...p, majLe: Date.now() }));
      return true;
    }
    const r = await fetch("/api/profil", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profil: { ...p, email: undefined } }),
    });
    return r.ok && (await r.json()).ok === true;
  } catch { return false; }
}

/** Le serveur identifie le compte à partir de la session Clerk. */
export async function chargerProfilCompte(emailVerifie?: string): Promise<ProfilInvestisseur | null> {
  const local = lireProfilLocal();
  const invite = emailVerifie && local?.email?.toLowerCase() === emailVerifie.toLowerCase() ? local : null;
  try {
    const r = await fetch("/api/profil", { cache: "no-store" });
    if (!r.ok) return null;
    const { profil } = await r.json();
    return profil ? { ...PROFIL_DEFAUT, ...profil } : invite;
  } catch { return null; }
}

export async function effacerProfilCompte(emailVerifie?: string): Promise<boolean> {
  try {
    const r = await fetch("/api/profil", { method: "DELETE" });
    if (!r.ok || !(await r.json()).ok) return false;
    if (emailVerifie && lireProfilLocal()?.email?.toLowerCase() === emailVerifie.toLowerCase()) {
      localStorage.removeItem(CLE);
    }
    return true;
  } catch { return false; }
}
