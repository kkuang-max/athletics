"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
export function StorageNotice() {
  const s = useStore();
  return s.hydrated && s.storageError ? (
    <div role="alert" className="storage-warning">
      Your browser could not save these changes. Keep this page open and{" "}
      <Link href="/profile">download your data from Profile</Link> before
      leaving. Free browser storage or enable site storage, then try again.
    </div>
  ) : null;
}
