"use client";

import FenetreSimulation from "./FenetreSimulation";
import type { Estimation } from "@/lib/estimations";

interface Props {
  estimations: Estimation[];
  simulationDisponible: boolean;
  onFermer: () => void;
  /** Ramène le client au formulaire pour corriger les valeurs estimées. */
  onVerifier?: () => void;
}

export default function PopupDonneesEstimees({ estimations, simulationDisponible, onFermer, onVerifier }: Props) {
  if (estimations.length === 0) return null;

  return (
    <FenetreSimulation titreId="titre-estimations" onFermer={onFermer}>
        <div className="px-6 py-5 md:px-7 bg-[#2A5C8A] text-[#F5F0E8]">
          <h2 id="titre-estimations" className="text-xl font-semibold pr-8">Montants estimés</h2>
          <p className="text-sm mt-2">
            Nous n’avons pas trouvé ces montants dans l’annonce. Nous les avons estimés pour votre simulation.
          </p>
        </div>

        {/* Liste des postes estimés */}
        <div className="px-6 py-4 md:px-7 max-h-[45dvh] overflow-y-auto">
          {estimations.map((e, i) => (
            <div key={e.champ} className="py-2.5" style={{ borderTop: i === 0 ? "none" : "0.5px solid rgba(26,22,18,0.1)" }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] font-semibold" style={{ color: "#1A1612" }}>{e.libelle}</span>
                <span className="text-[14px] font-bold whitespace-nowrap" style={{ color: "#2A5C8A" }}>{e.affichage}</span>
              </div>
              <p className="text-[11.5px] mt-1" style={{ color: "rgba(26,22,18,0.72)", lineHeight: 1.5 }}>{e.methode}</p>
            </div>
          ))}
        </div>

        {/* Pied */}
        <div className="px-6 pb-6 md:px-7">
          <div className="rounded-lg px-3.5 py-3 mb-4"
            style={{ background: "rgba(42,92,138,0.08)", border: "1px solid rgba(42,92,138,0.2)" }}>
            <p className="text-[12px]" style={{ color: "rgba(26,22,18,0.72)", lineHeight: 1.55 }}>
              Ces montants apparaissent <strong style={{ color: "#2A5C8A" }}>en bleu</strong> dans le formulaire.
              Vous pouvez les modifier à tout moment.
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
              {simulationDisponible ? "Voir ma simulation" : "Fermer le détail"}
            </button>
          </div>
        </div>
    </FenetreSimulation>
  );
}
