// Même espace fine insécable que le format numérique fr-FR. On travaille sur
// les caractères pour ne jamais arrondir un montant ni perdre ses décimales.
export const ESPACE_MILLIERS = "\u202f";

export function afficherNombre(valeur: string): string {
  const match = /^(-?)(\d*)(?:[.,](\d*))?$/.exec(valeur);
  if (!match) return valeur;
  const [, signe, entier, fraction] = match;
  const groupes = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_MILLIERS);
  return signe + groupes + (fraction === undefined ? "" : "," + fraction);
}

// Les états du simulateur conservent leurs chaînes numériques à point décimal.
export function lireNombre(texte: string): string | null {
  const nombre = texte.replace(/[ \u00a0\u202f]/g, "").replace(/€$/, "").replace(",", ".").replace(/^−/, "-");
  if (!/^-?\d*(?:\.\d*)?$/.test(nombre)) return null;
  if (!/\d/.test(nombre)) return nombre;
  return Number.isFinite(Number(nombre)) ? nombre : null;
}

export function positionCurseur(affichage: string, caracteres: number): number {
  let index = 0;
  while (caracteres > 0 && index < affichage.length) {
    if (affichage[index] !== ESPACE_MILLIERS) caracteres--;
    index++;
  }
  return index;
}

// Dans le contenu éditorial, seules les quantités déjà groupées sont visées.
// Une année, un code postal ou une référence restent tels qu'ils ont été écrits.
export function espacesFines(texte: string): string {
  return texte.replace(/(\d)[ \u00a0](?=\d{3}\b)/g, "$1" + ESPACE_MILLIERS);
}
