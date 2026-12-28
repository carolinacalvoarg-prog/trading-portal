import type { Metadata } from "next";
import { Nav } from "../nav";
import { FundedRules } from "./funded-rules";
import { RiskCalculator } from "./risk-calculator";

export const metadata: Metadata = { title: "Riesgo" };

export default function RiesgoPage() {
  return (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
        <RiskCalculator />
        <FundedRules />
      </main>
    </>
  );
}
