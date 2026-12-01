import type { Metadata } from "next";
import { CompareFlowView } from "@/components/views/flow/CompareFlowView";

export const metadata: Metadata = { title: "Compare" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CompareFlowView id={id} />;
}
