import { Suspense } from "react";
import { Calculator, CalculatorRoute } from "@/components/Calculator";
import { emptyRegisters } from "@/lib/calculator";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#calculator">
        Skip to Calculator
      </a>
      <div className="stage">
        <h1 className="sr-only" translate="no">
          Top Five Keys
        </h1>
        <Suspense fallback={<Calculator initialRegisters={emptyRegisters()} />}>
          <CalculatorRoute />
        </Suspense>
      </div>
    </>
  );
}
