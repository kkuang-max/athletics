"use client";
import { useStore } from "@/lib/store";
export function StorageNotice() {
  const s = useStore();
  return s.hydrated && s.storageError ? (
    <div role="alert" className="storage-warning">
      Your browser could not save these changes. Keep this page open, free
      browser storage or enable site storage, then try again.
    </div>
  ) : null;
}
