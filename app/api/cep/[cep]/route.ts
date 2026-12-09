import { NextResponse } from "next/server";
import { lookupCep } from "@/lib/cep";
export async function GET(_: Request, { params }: { params: { cep: string } }) {
  const r = await lookupCep(params.cep);
  return r ? NextResponse.json(r) : NextResponse.json({ error: "CEP não encontrado" }, { status: 404 });
}
