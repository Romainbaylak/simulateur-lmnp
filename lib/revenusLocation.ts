export type Occupation = { bas: string; moyen: string; haut: string };

export function occupationValide({ bas, moyen, haut }: Occupation) {
  return [bas, moyen, haut].every(t => Number(t) > 0 && Number(t) <= 100)
    && Number(bas) <= Number(moyen) && Number(moyen) <= Number(haut);
}

export function loyerSaisonnier(nuitee: number, taux: number) {
  return nuitee * (taux / 100) * 365 / 12;
}
