import type { Metadata } from "next";
import { ExploreView } from "@/components/views/ExploreView";

export const metadata: Metadata = { title: "Explore" };

export default function Page() {
  return <ExploreView />;
}
