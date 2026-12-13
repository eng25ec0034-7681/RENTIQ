import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminDisputesClient } from "./AdminDisputesClient";

export default async function AdminDisputesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: roleRow, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "super_admin"])
    .maybeSingle();

  if (error || !roleRow) {
    redirect("/");
  }

  return <AdminDisputesClient />;
}
