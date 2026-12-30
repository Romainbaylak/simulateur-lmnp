"use client";

import DialogueRapport from "./DialogueRapport";
import Link from "next/link";

interface Props {
  onGenerate: () => void;
  onClose: () => void;
  onPayUnit: () => void;
  weekCount: number;
}

export const PDF_WEEK_LIMIT = 5;

export default function PopupPDFStarter({ onGenerate, onClose, onPayUnit, weekCount }: Props) {
  const remaining = Math.max(0, PDF_WEEK_LIMIT - weekCount);

  return (
    <DialogueRapport titre="Votre rapport PDF" fermer={onClose}>
      <p className="text-[#705C50]">Abonnement Investisseur</p>
      <div className="my-5 rounded-2xl bg-[#E7F1E9] text-[#175639] p-4">
        <strong className="text-2xl">{remaining} / {PDF_WEEK_LIMIT}</strong>
        <p className="text-sm">{remaining === 1 ? "export disponible" : "exports disponibles"} cette semaine</p>
      </div>
      {remaining > 0 ? (
        <button type="button" onClick={onGenerate} className="w-full py-3.5 rounded-xl font-bold bg-[#1A4A35] hover:bg-[#103B29] text-white">
          Générer le PDF
        </button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[#705C50]">Vos exports seront renouvelés lundi.</p>
          <button type="button" onClick={onPayUnit} className="w-full py-3.5 rounded-xl font-bold bg-[#B54B1D] hover:bg-[#A94319] text-white">
            Acheter à l’unité · 2,99 €
          </button>
          <Link href="/tarifs" onClick={onClose} className="block text-center font-semibold py-3.5 rounded-xl border border-[#4E1F12]/20 hover:bg-[#F3ECE3]">
            Passer au plan Pro
          </Link>
        </div>
      )}
    </DialogueRapport>
  );
}
