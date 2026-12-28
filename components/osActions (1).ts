"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
function back(msg: string, erro = false): never {
  revalidatePath("/os");
  redirect(`/os?${erro ? "erro" : "ok"}=${encodeURIComponent(msg)}`);
}

export async function createOsAction(fd: FormData) {
  const sb = supabaseServer();
  let customer = s(fd, "customer_id");
  if (!customer) {
    const name = s(fd, "new_name");
    if (!name) back("Escolha um cliente ou digite o nome do novo.", true);
    const c = await sb.from("customers").insert({ name, whatsapp: s(fd, "new_whatsapp") }).select("id").single();
    if (c.error) back("Não foi possível cadastrar o cliente.", true);
    customer = c.data!.id;
  }
  const keys = ["service_address", "equipment", "brand", "model", "serial_number", "accessories", "physical_condition", "reported_issue", "requested_service", "initial_diagnosis", "responsible", "notes"];
  const { error } = await sb.from("work_orders").insert({
    customer_id: customer, ...Object.fromEntries(keys.map((k) => [k, s(fd, k)])),
    charged_amount: s(fd, "charged_amount") ? Number(s(fd, "charged_amount")) : null,
  });
  if (error) back("Não foi possível salvar a OS.", true);
  back("OS aberta.");
}

export async function updateOsAction(id: string, fd: FormData) {
  const amount = s(fd, "charged_amount");
  const { error } = await supabaseServer().from("work_orders").update({
    status: s(fd, "status"), initial_diagnosis: s(fd, "initial_diagnosis"),
    charged_amount: amount ? Number(amount) : null,
  }).eq("id", id);
  if (error) back("Não foi possível atualizar.", true);
  back("OS atualizada.");
}
