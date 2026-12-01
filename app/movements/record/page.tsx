import type { Metadata } from "next";
import { Suspense } from "react";
import { RecordView } from "@/components/views/RecordView";

export const metadata: Metadata = { title: "Record attempt" };

export default function Page() {
  return (
    <Suspense>
      <RecordView />
    </Suspense>
  );
}
