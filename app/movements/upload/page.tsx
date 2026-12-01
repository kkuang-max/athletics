import { redirect } from "next/navigation";
import { movementFor } from "@/lib/catalog";

/** Old upload URL: send to the new analysis flow. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const mv = sp.skill ? movementFor(sp.skill) : undefined;
  redirect(mv ? `/analyze?movement=${mv.id}` : "/analyze");
}
