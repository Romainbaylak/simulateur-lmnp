"use client";

import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { afficherNombre, ESPACE_MILLIERS, lireNombre, positionCurseur } from "@/lib/nombres";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  value: string;
  onValueChange: (nombre: string) => void;
};

// Un champ HTML de type number n'accepte pas les séparateurs de milliers.
// La chaîne en cours d'édition conserve aussi la virgule et les zéros finaux.
export default function ChampNombre({ value, onValueChange, onBlur, onKeyDown, min, max, step, ...props }: Props) {
  const champ = useRef<HTMLInputElement>(null);
  const [edition, setEdition] = useState<{ saisie: string; valeur: string; curseur: number } | null>(null);
  const actif = edition && (edition.valeur === value ||
    (value !== "" && edition.valeur !== "" && Number(edition.valeur) === Number(value)));
  const affichage = afficherNombre(actif ? edition.saisie : value);

  // Réutiliser les contraintes natives des formulaires et les pas du clavier.
  function champNatif() {
    const input = document.createElement("input");
    input.type = "number";
    if (min != null) input.min = String(min);
    if (max != null) input.max = String(max);
    if (step != null) input.step = String(step);
    input.value = value;
    return input;
  }

  useLayoutEffect(() => {
    const input = champ.current!;
    if (input.form) input.setCustomValidity(champNatif().validationMessage);
    if (actif && document.activeElement === input) {
      const index = positionCurseur(affichage, edition.curseur);
      input.setSelectionRange(index, index);
    }
  }, [edition, affichage, value, min, max, step]);

  return <input {...props} ref={champ} type="text" inputMode="decimal" value={affichage}
    onChange={e => {
      const input = e.currentTarget;
      const texte = input.value;
      const fin = input.selectionStart ?? texte.length;
      let saisie = lireNombre(texte);
      if (saisie === null) return;
      let curseur = texte.slice(0, fin).replace(/[ \u00a0\u202f€]/g, "").length;
      // Si la suppression ne touchait qu'un séparateur, effacer le chiffre voisin.
      const action = (e.nativeEvent as InputEvent).inputType;
      if (affichage[fin] === ESPACE_MILLIERS && texte.length === affichage.length - 1 &&
          saisie === lireNombre(affichage) && (action === "deleteContentBackward" || action === "deleteContentForward")) {
        if (action === "deleteContentBackward") curseur--;
        saisie = saisie.slice(0, curseur) + saisie.slice(curseur + 1);
      }
      // Un champ prérempli à zéro doit accepter la frappe immédiatement.
      const sansZeros = saisie.replace(/^(-?)0+(?=\d)/, "$1");
      curseur = Math.max(0, curseur - (saisie.length - sansZeros.length));
      saisie = sansZeros;
      const valeur = /\d/.test(saisie) ? saisie.replace(/\.$/, "") : "";
      setEdition({ saisie, valeur, curseur });
      onValueChange(valeur);
    }}
    onKeyDown={e => {
      onKeyDown?.(e);
      if (e.defaultPrevented || step === "any" || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const input = champNatif();
      if (e.key === "ArrowUp") input.stepUp();
      else input.stepDown();
      setEdition(null);
      onValueChange(input.value);
    }}
    onBlur={e => { setEdition(null); onBlur?.(e); }} />;
}
