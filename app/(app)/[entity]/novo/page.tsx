import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { ENTITIES, isEntityKey } from "@/lib/entities";
import { loadOptions } from "@/lib/repo/entities";
import { EntityForm } from "@/components/EntityForm";
import { saveEntityAction } from "../../actions";

export default async function New({ params }: { params: { entity: string } }) {
  if (!isEntityKey(params.entity)) notFound();
  const c = ENTITIES[params.entity];
  const options = await loadOptions(supabaseServer());
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-nexus-dark">Novo {c.singular.toLowerCase()}</h1>
      <EntityForm action={saveEntityAction.bind(null, c.key, null)} fields={c.fields} options={options} values={{ status: "ativo" }} submitLabel="Cadastrar" cancelHref={`/${c.key}`} />
    </div>
  );
}
