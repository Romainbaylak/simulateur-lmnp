"use client";
import { useEffect, useRef, type ReactNode } from "react";

export default function FenetreSimulation({ titreId, onFermer, children }: {
  titreId: string;
  onFermer: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={titreId} onCancel={e => { e.preventDefault(); onFermer(); }}
      onClick={e => { if (e.target === e.currentTarget) onFermer(); }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg max-h-[94dvh] rounded-2xl bg-transparent text-[#1A1612] shadow-2xl backdrop:bg-[#1A1612]/55 backdrop:backdrop-blur-sm">
      <div className="relative bg-[#F5F0E8]">
        <button type="button" onClick={onFermer} aria-label="Fermer"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#F5F0E8] text-[#4E1F12] text-xl hover:bg-[#EDE7DC]">×</button>
        {children}
      </div>
    </dialog>
  );
}
