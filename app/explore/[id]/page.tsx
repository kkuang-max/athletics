import type { Metadata } from "next";
import { ReferenceView } from "@/components/views/ReferenceView";

export const metadata: Metadata = { title: "Technique model" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReferenceView id={decodeURIComponent(id)} />;
}
