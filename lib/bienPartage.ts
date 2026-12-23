import type { AnnonceExtraite } from "./estimations";

// Fiche courte dans le fragment du lien. Aucune URL à consulter, aucun
// financement personnel ni rendement fourni par l'expéditeur.
export function lireBienPartage(fragment: string): AnnonceExtraite | null {
  if (!fragment.startsWith("#bien=") || fragment.length > 400) return null;
  const p = new URLSearchParams(fragment.slice(1));
  const type = p.get("bien");
  const prix = Number(p.get("prix"));
  const surface = Number(p.get("surface"));
  const pieces = Number(p.get("pieces"));
  const villeLabel = p.get("ville") ?? "";
  const codePostal = p.get("cp") ?? "";
  if ((type !== "ap" && type !== "ma") ||
      !Number.isInteger(prix) || prix < 5000 || prix > 50_000_000 ||
      !Number.isFinite(surface) || surface < 6 || surface > 2000 ||
      !Number.isInteger(pieces) || pieces < 1 || pieces > 30 ||
      !/^\d{5}$/.test(codePostal) || !/^[A-Za-zÀ-ÖØ-öø-ÿŒœ][A-Za-zÀ-ÖØ-öø-ÿŒœ ’'-]{1,60}$/.test(villeLabel)) return null;
  return { source: "Fiche partagée", url: "", type, prix, surface, pieces, villeLabel, codePostal, neuf: p.get("neuf") === "1" };
}

export function tauxNotaire(a?: AnnonceExtraite | null) {
  return a?.neuf || a?.source === "SeLoger Neuf" ? 0.025 : 0.075;
}
