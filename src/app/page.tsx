import { redirect } from "next/navigation";
import { signedIn } from "@/lib/server/auth";
import Admin from "./Admin";
export const dynamic = "force-dynamic";
export default async function AdminPage() {
  if (!(await signedIn())) redirect("/login");
  return <Admin configured authenticated />;
}
