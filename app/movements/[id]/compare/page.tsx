import type { Metadata } from "next";
import { Suspense } from "react";
import { CompareView } from "@/components/views/CompareView";

export const metadata: Metadata = { title: "Comparison studio" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <CompareView id={id} />
    </Suspense>
  );
}
