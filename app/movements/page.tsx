import type { Metadata } from "next";
import { Suspense } from "react";
import { MovementsView } from "@/components/views/MovementsView";

export const metadata: Metadata = { title: "My movements" };

export default function Page() {
  return (
    <Suspense>
      <MovementsView />
    </Suspense>
  );
}
