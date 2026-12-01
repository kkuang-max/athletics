import type { Metadata } from "next";
import { UploadReferenceView } from "@/components/views/UploadReferenceView";

export const metadata: Metadata = { title: "Upload a reference" };

export default function Page() {
  return <UploadReferenceView />;
}
