import type { Metadata } from "next";
import { AttemptView } from "@/components/views/AttemptView";

export const metadata: Metadata = { title: "Movement studio" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AttemptView id={id} />;
}
