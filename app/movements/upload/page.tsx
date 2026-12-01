import type { Metadata } from "next";
import { Suspense } from "react";
import { UploadView } from "@/components/views/UploadView";

export const metadata: Metadata = { title: "Upload a video" };

export default function Page() {
  return (
    <Suspense>
      <UploadView />
    </Suspense>
  );
}
