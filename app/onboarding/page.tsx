import type { Metadata } from "next";
import { OnboardingView } from "@/components/views/OnboardingView";

export const metadata: Metadata = { title: "Welcome" };

export default function Page() {
  return <OnboardingView />;
}
