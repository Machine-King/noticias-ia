import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");

  if (!token) {
    return redirect("/suscribirse?status=invalid");
  }

  if (!SUPABASE_SERVICE_KEY) {
    return new Response("SUPABASE_SERVICE_KEY missing", { status: 500 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });

  const { data: sub } = await supabase
    .from("subscribers")
    .select("id, confirmed")
    .eq("confirm_token", token)
    .maybeSingle();

  if (!sub) {
    return redirect("/suscribirse?status=invalid");
  }
  if (sub.confirmed) {
    return redirect("/suscribirse?status=already");
  }

  const { error } = await supabase
    .from("subscribers")
    .update({ confirmed: true })
    .eq("id", sub.id);

  if (error) {
    console.error("Confirm failed:", error);
    return new Response("Error confirming", { status: 500 });
  }

  return redirect("/suscribirse?status=confirmed");
}
