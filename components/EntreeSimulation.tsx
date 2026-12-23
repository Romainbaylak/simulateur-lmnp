type Props = {
  manuel: boolean;
  enCours: boolean;
  onAnnonce: () => void;
  onManuel: () => void;
};

export default function EntreeSimulation({ manuel, enCours, onAnnonce, onManuel }: Props) {
  return (
    <div className="relative bg-[#4E1F12] text-center text-[#F5F0E8] px-4 pt-[clamp(3rem,9svh,7rem)] pb-36">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block overflow-hidden">
        <div className="absolute left-0 bottom-0 w-1/4 max-w-md aspect-[360/295] bg-[url('/toits.svg')] bg-cover opacity-25" />
        <div className="absolute right-0 bottom-0 w-[23%] max-w-md aspect-[360/295] bg-[url('/toits.svg')] bg-cover -scale-x-100 opacity-25" />
      </div>
      <h1 className="text-[clamp(2.15rem,5.3vw,4.5rem)] font-medium tracking-[-0.045em] leading-[1.07]">
        Votre projet LMNP<br />
        <span className="text-[#EF8855]">est-il rentable&nbsp;?</span>
      </h1>
      <div role="group" aria-label="Mode de saisie"
        className="flex bg-[#36150D]/60 border border-white/20 p-1 rounded-full mx-auto mt-9 w-full max-w-[302px]">
        <button type="button" aria-pressed={!manuel} onClick={onAnnonce} disabled={enCours}
          className="flex-1 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition-colors hover:bg-white/10 aria-pressed:bg-[#F5F0E8] aria-pressed:text-[#4E1F12]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19" />
          </svg>
          Annonce
        </button>
        <button type="button" aria-pressed={manuel} onClick={onManuel} disabled={enCours}
          className="flex-1 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition-colors hover:bg-white/10 aria-pressed:bg-[#F5F0E8] aria-pressed:text-[#4E1F12]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 21h7" />
          </svg>
          Manuel
        </button>
      </div>
    </div>
  );
}
