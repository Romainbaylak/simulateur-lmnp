"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function DialogueRapport({ titre, fermer, large, children }: {
  titre: string; fermer: () => void; large?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogue = ref.current!;
    dialogue.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialogue.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <dialog ref={ref} aria-label={titre} onCancel={fermer} onClick={e => { if (e.target === e.currentTarget) fermer(); }}
      className={"m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl bg-[#FFFCF7] p-0 text-[#4E1F12] shadow-xl backdrop:bg-[#32180F]/50 backdrop:backdrop-blur-sm " +
        (large ? "max-w-3xl" : "max-w-md")}>
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="text-xl sm:text-2xl tracking-tight font-bold">{titre}</h2>
          <button type="button" aria-label="Fermer" onClick={fermer} className="shrink-0 rounded-full bg-[#F3ECE3] w-8 h-8 text-xl leading-none hover:bg-[#F9E6DA]">×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
