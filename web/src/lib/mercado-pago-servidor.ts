import "server-only";
import { supabaseConfig } from "./config";
import { apiMercadoPago, ordemPixTeste } from "./mercado-pago";
import { clienteAuth } from "./supabase/acessos";

export function ambienteMercadoPago() {
  const config = supabaseConfig();
  const token = process.env.ERP_MP_TOKEN_TESTE?.trim();
  const recebedor = process.env.ERP_MP_RECEBEDOR_TESTE?.trim();
  const segredo = process.env.ERP_MP_SEGREDO_WEBHOOK?.trim();
  const chave = process.env.ERP_MP_SERVICE_KEY?.trim();
  if (
    process.env.ERP_MP_AMBIENTE !== "teste" ||
    !config?.local ||
    !token ||
    !recebedor ||
    !/^\d+$/.test(recebedor) ||
    !segredo ||
    !chave ||
    chave === config.key
  )
    return null;
  const banco = clienteAuth(chave);
  return banco && { banco, recebedor, segredo, api: apiMercadoPago(token) };
}

export async function registrarOrdem(
  ambiente: NonNullable<ReturnType<typeof ambienteMercadoPago>>,
  dados: unknown,
  esperado: { ordem?: string; ref?: string },
) {
  const ordem = ordemPixTeste(dados, ambiente.recebedor);
  if (
    !ordem ||
    (esperado.ordem && ordem.id !== esperado.ordem) ||
    (esperado.ref && ordem.ref !== esperado.ref)
  )
    return "divergente";
  const { data, error } = await ambiente.banco.rpc("financeiro_mp_confirmar", {
    p_ref: ordem.ref,
    p_ordem: ordem.id,
    p_transacao: ordem.transacao,
    p_valor: ordem.valor,
    p_estado: ordem.estado,
    p_atualizada: ordem.atualizada,
    p_sandbox: ordem.sandbox,
    p_codigo: ordem.codigo,
    p_expira: ordem.expira,
  });
  if (error) throw new Error("Não foi possível registrar a ordem.");
  return data;
}
