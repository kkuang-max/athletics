import type { Metadata } from "next";
import { Suspense } from "react";
import { SportStep } from "@/components/views/flow/SportStep";

export const metadata: Metadata = { title: "New analysis" };

export default function Page() {
  return (
    <Suspense>
      <SportStep />
    </Suspense>
  );
}
