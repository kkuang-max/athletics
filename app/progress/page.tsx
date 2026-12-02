import type { Metadata } from "next";
import { Suspense } from "react";
import { JourneyView } from "@/components/views/JourneyView";

export const metadata: Metadata = { title: "My progress" };
export default function Page() {
  return (
    <Suspense>
      <JourneyView />
    </Suspense>
  );
}
