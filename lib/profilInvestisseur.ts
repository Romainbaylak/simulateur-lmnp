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

export function ecrireProfilLocal(p: ProfilInvestisseur): void {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(CLE, JSON.stringify({ ...p, majLe: Date.now() })); } catch { /* quota */ }
}

export function effacerProfilLocal(): void {
  if (typeof window === "undefined") return;
  try { localStorage.removeItem(CLE); } catch { /* ignore */ }
}

/** Enregistre le profil sur le compte du client, en plus du poste local. */
export async function sauvegarderProfil(p: ProfilInvestisseur, userId?: string): Promise<void> {
  ecrireProfilLocal(p);
  if (!userId) return;
  try {
    await fetch("/api/profil", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, profil: p }),
    });
  } catch { /* le profil local suffit si le réseau manque */ }
}

/** Récupère le profil du compte, et le recopie en local. */
export async function chargerProfilCompte(userId: string): Promise<ProfilInvestisseur | null> {
  try {
    const r = await fetch(`/api/profil?userId=${encodeURIComponent(userId)}`);
    if (!r.ok) return null;
    const { profil } = await r.json();
    if (!profil) return null;
    const complet = { ...PROFIL_DEFAUT, ...profil } as ProfilInvestisseur;
    ecrireProfilLocal(complet);
    return complet;
  } catch { return null; }
}
