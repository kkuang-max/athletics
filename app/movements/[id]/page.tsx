import type { Metadata } from "next";
import { AnalysisView } from "@/components/views/flow/AnalysisView";

export const metadata: Metadata = { title: "Analysis" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AnalysisView id={id} />;
}
