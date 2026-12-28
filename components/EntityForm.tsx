import type { FormState } from "@/app/(app)/actions";
import { MiniFormClient } from "@/components/EntityFormClient";
export { EntityForm, Fields } from "@/components/EntityFormClient";
export { inputClass } from "@/components/inputClass";

/**
 * Formulário pequeno (observações, estoque, categorias, configurações).
 * Roda no servidor: monta os campos aqui e entrega o resultado pronto ao navegador,
 * porque funções não podem ser passadas para componentes de cliente.
 */
export function MiniForm({ children, ...props }: { action: (s: FormState, fd: FormData) => Promise<FormState>; children: (e?: Record<string, string>) => React.ReactNode; submitLabel: string; className?: string }) {
  return <MiniFormClient {...props}>{children(undefined)}</MiniFormClient>;
}
