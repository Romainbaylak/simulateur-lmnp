"use client";

import { useEffect } from "react";
import type { Estimation } from "@/lib/estimations";

interface Props {
  estimations: Estimation[];
  source?: string;
  onFermer: () => void;
  /** Ramène le client au formulaire pour corriger les valeurs estimées. */
  onVerifier?: () => void;
}

export default function PopupDonneesEstimees({ estimations, source, onFermer, onVerifier }: Props) {
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onFermer]);

  if (estimations.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center px-4 py-6 overflow-y-auto"
      style={{ background: "rgba(26,22,18,0.55)", backdropFilter: "blur(2px)" }}
      onClick={e => { if (e.target === e.currentTarget) onFermer(); }}>

      <div className="relative w-full max-w-md rounded-2xl my-auto overflow-hidden"
        style={{ background: "#F5F0E8", boxShadow: "0 24px 60px rgba(26,22,18,0.22)", border: "0.5px solid rgba(26,22,18,0.1)" }}>

        <button onClick={onFermer}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full transition-opacity hover:opacity-70 z-10"
          style={{ background: "rgba(245,240,232,0.18)", color: "#F5F0E8", fontSize: 16 }}>×</button>

        {/* Bandeau */}
        <div className="px-6 py-5 md:px-7" style={{ background: "#2A5C8A" }}>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] mb-1.5" style={{ color: "rgba(245,240,232,0.7)" }}>
            Données estimées
          </div>
          <h2 className="font-bold pr-8" style={{ fontSize: 19, color: "#F5F0E8", letterSpacing: "-0.02em", lineHeight: 1.25 }}>
            {estimations.length} poste{estimations.length > 1 ? "s" : ""} ne figurai{estimations.length > 1 ? "ent" : "t"} pas dans l&apos;annonce
          </h2>
          <p className="text-[12.5px] mt-2" style={{ color: "rgba(245,240,232,0.82)", lineHeight: 1.55 }}>
            {source ? `${source} ne publie pas ces montants` : "L'annonce ne publie pas ces montants"}, mais ils ont forcément un coût.
            Nous les avons estimés pour que la simulation soit complète.
          </p>
        </div>

        {/* Liste des postes estimés */}
        <div className="px-6 py-4 md:px-7 max-h-[45vh] overflow-y-auto">
          {estimations.map((e, i) => (
            <div key={e.champ} className="py-2.5" style={{ borderTop: i === 0 ? "none" : "0.5px solid rgba(26,22,18,0.1)" }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-semibold" style={{ color: "#1A1612" }}>{e.libelle}</span>
                <span className="text-[14px] font-bold whitespace-nowrap" style={{ color: "#2A5C8A" }}>{e.affichage}</span>
              </div>
              <p className="text-[11.5px] mt-1" style={{ color: "rgba(26,22,18,0.5)", lineHeight: 1.5 }}>{e.methode}</p>
            </div>
          ))}
        </div>

        {/* Pied */}
        <div className="px-6 pb-6 md:px-7">
          <div className="rounded-lg px-3.5 py-3 mb-4"
            style={{ background: "rgba(42,92,138,0.08)", border: "1px solid rgba(42,92,138,0.2)" }}>
            <p className="text-[12px]" style={{ color: "rgba(26,22,18,0.72)", lineHeight: 1.55 }}>
              Ces montants apparaissent <strong style={{ color: "#2A5C8A" }}>en bleu</strong> dans le formulaire.
              Remplacez-les par vos chiffres réels dès que vous les avez : la simulation se met à jour aussitôt.
            </p>
          </div>

          <div className="flex flex-col md:flex-row gap-2.5">
            {onVerifier && (
              <button type="button" onClick={onVerifier}
                className="flex-1 py-3 rounded-xl text-[14px] font-bold transition-opacity hover:opacity-[0.88]"
                style={{ background: "#2A5C8A", color: "#F5F0E8", border: "none", cursor: "pointer" }}>
                Vérifier ces montants
              </button>
            )}
            <button type="button" onClick={onFermer}
              className="flex-1 py-3 rounded-xl text-[14px] font-semibold transition-opacity hover:opacity-[0.88]"
              style={{ background: "#EDE7DC", color: "#1A1612", border: "0.5px solid rgba(26,22,18,0.15)", cursor: "pointer" }}>
              Voir ma simulation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
