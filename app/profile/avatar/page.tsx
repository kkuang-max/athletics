import type { Metadata } from "next";
import { Suspense } from "react";
import { AvatarView } from "@/components/views/AvatarView";

export const metadata: Metadata = { title: "Avatar setup" };

export default function Page() {
  return (
    <Suspense>
      <AvatarView />
    </Suspense>
  );
}
