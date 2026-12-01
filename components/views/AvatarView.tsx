"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { actions, useStore } from "@/lib/store";
import type { Avatar } from "@/lib/skeleton";
import { AvatarEditor } from "@/components/AvatarEditor";
import { IconBack } from "@/components/Icons";
import { Loading } from "./common";

export function AvatarView() {
  const s = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const [draft, setDraft] = useState<Avatar | null>(null);
  if (!s.hydrated) return <Loading />;
  const value = draft ?? s.avatar;
  const next = search.get("next") ?? "/profile";
  return (
    <main className="page">
      <div className="title-row">
        <div>
          <Link href="/profile" className="back-link">
            <IconBack size={16} /> Profile
          </Link>
          <h1 className="e-x h1">Your avatar</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {draft && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDraft(null)}>
              Discard changes
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              actions.saveAvatar(value);
              router.push(next);
            }}
          >
            Save avatar
          </button>
        </div>
      </div>
      <p className="muted" style={{ margin: 0, maxWidth: 640, lineHeight: 1.5 }}>
        Every reference and every reconstruction is replayed on this body, so comparisons are like for like. You can update
        it any time — past attempts re-render with the new proportions.
      </p>
      <AvatarEditor value={value} onChange={setDraft} />
    </main>
  );
}
