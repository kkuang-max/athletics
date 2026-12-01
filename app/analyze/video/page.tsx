import type { Metadata } from "next";
import { Suspense } from "react";
import { VideoStep } from "@/components/views/flow/VideoStep";

export const metadata: Metadata = { title: "Check your footage" };

export default function Page() {
  return (
    <Suspense>
      <VideoStep />
    </Suspense>
  );
}
