"use client";
import { useState } from "react";
import Simulateur from "@/components/Simulateur";
import Logo from "@/components/Logo";
import Link from "next/link";
import HeaderAuth from "@/components/HeaderAuth";
import MobileHeader from "@/components/MobileHeader";

export default function Home() {
  const [resultsShown, setResultsShown] = useState(false);
  return (
    <main className="min-h-screen flex flex-col bg-[#F5F0E8]">
      <header className="sticky top-0 z-50 bg-[#4E1F12] border-b border-[#F5F0E8]/15">
        <div className="hidden md:flex max-w-6xl mx-auto px-6 py-4 items-center justify-between">
          <a href="/?reset=1" aria-label="Accueil toutlmnp"><Logo variant="light" /></a>
          <nav className="flex items-center gap-5 lg:gap-8 text-sm text-[#F5F0E8]">
            <Link href="/comment-ca-marche" className="hover:underline underline-offset-4">Guide</Link>
            <Link href="/blog" className="hover:underline underline-offset-4">Articles</Link>
            <Link href="/tarifs" className="hover:underline underline-offset-4">Abonnements</Link>
            <Link href="/contact" className="hover:underline underline-offset-4">Contact</Link>
          </nav>
          <div className="flex items-center gap-2">
            <HeaderAuth dark />
            {resultsShown && <a href="/?reset=1#simulateur"
              className="text-sm font-medium px-4 py-2 rounded-md hover:opacity-90 bg-[#C95B2A] text-[#F5F0E8]">
              Nouvelle simulation
            </a>}
          </div>
        </div>
        <MobileHeader accueil={!resultsShown} simulerHref="/?reset=1#simulateur" />
      </header>

      <Simulateur onShowResults={setResultsShown} />

      <footer className="mt-auto border-t border-[#4E1F12]/10 py-6 px-4 text-xs text-[#706055]">
        <div className="max-w-6xl mx-auto md:px-2 flex flex-col-reverse md:flex-row justify-between items-center gap-3">
          <p>© 2026 toutlmnp · Simulation indicative</p>
          <nav className="flex flex-wrap justify-center gap-4 md:gap-6">
            <Link href="/legal#mentions" className="hover:underline">Mentions légales</Link>
            <Link href="/legal#confidentialite" className="hover:underline">Confidentialité</Link>
            <Link href="/legal#cgv" className="hover:underline">CGV</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
