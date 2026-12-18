import { redirect } from "next/navigation";
import { ready, signedIn } from "@/lib/server/auth";
import Admin from "../Admin";
export const dynamic = "force-dynamic";
export default async function LoginPage() {
  if (await signedIn()) redirect("/");
  return <Admin configured={ready()} authenticated={false} />;
}
