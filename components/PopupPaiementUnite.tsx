"use client";
import DialogueRapport from "./DialogueRapport";
import Link from "next/link";
import { useStripeCheckout } from "@/lib/useStripeCheckout";
import type { SimulationData } from "@/lib/computeResultats";

const PRICE_RAPPORT = "price_1U6XRgDnqWNMNvvGDs7dODoN";

interface Props {
  onClose: () => void;
  simulationData?: SimulationData;
}

export default function PopupPaiementUnite({ onClose, simulationData }: Props) {
  const { redirectToCheckout, loading, error } = useStripeCheckout();

  const handlePay = () => {
    redirectToCheckout({
      priceId: PRICE_RAPPORT,
      mode: "payment",
      simulationData,
    });
  };

  return (
    <DialogueRapport titre="Rapports détaillés" fermer={onClose}>
      <p className="text-[#705C50] mb-5">Retrouvez la synthèse, le rapport complet et le dossier bancaire de votre projet.</p>
      <button type="button" onClick={handlePay} disabled={loading}
        className="w-full py-3.5 rounded-2xl font-bold bg-[#B54B1D] hover:bg-[#A94319] text-white disabled:opacity-60">
        {loading ? "Redirection…" : <>
          <span className="block">Payer 2,99 €</span>
          <span className="block mt-0.5 text-sm font-normal">Paiement unique pour cette simulation</span>
        </>}
      </button>
      {error && <p role="alert" className="text-sm text-center mt-3 text-[#A43F1A]">{error}</p>}
      <Link href="/tarifs" onClick={onClose}
        className="block text-center mt-3 py-3.5 rounded-2xl border border-[#4E1F12]/20 hover:bg-[#F3ECE3]">
        <strong className="block">Voir les abonnements</strong>
        <span className="block mt-0.5 text-sm text-[#705C50]">À partir de 7,99 € par mois</span>
      </Link>
    </DialogueRapport>
  );
}
