/** O Next 14 pode guardar respostas de fetch em cache. Dados de gestão nunca podem ficar "velhos": sempre no-store. */
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });
