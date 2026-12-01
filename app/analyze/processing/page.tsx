import type { Metadata } from "next";
import { ProcessingView } from "@/components/views/flow/ProcessingView";

export const metadata: Metadata = { title: "Analysing" };

export default function Page() {
  return <ProcessingView />;
}
