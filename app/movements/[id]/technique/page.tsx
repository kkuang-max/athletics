import type { Metadata } from "next";
import { TechniqueView } from "@/components/views/flow/TechniqueView";

export const metadata: Metadata = { title: "Technique" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TechniqueView id={id} />;
}
