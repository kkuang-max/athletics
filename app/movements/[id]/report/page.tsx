import type { Metadata } from "next";
import { ReportView } from "@/components/views/flow/ReportView";

export const metadata: Metadata = { title: "Feedback report" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportView id={id} />;
}
