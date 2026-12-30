"use client";
import { useState } from "react";
import Simulateur from "@/components/Simulateur";
import CadreSimulation from "@/components/CadreSimulation";

export default function Home() {
  const [resultsShown, setResultsShown] = useState(false);
  return (
    <CadreSimulation resultsShown={resultsShown}>
      <Simulateur onShowResults={setResultsShown} />
    </CadreSimulation>
  );
}
