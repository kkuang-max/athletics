import type { Metadata } from "next";
import { ProgressView } from "@/components/views/flow/ProgressView";

export const metadata: Metadata = { title: "Progress" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProgressView id={id} />;
}
