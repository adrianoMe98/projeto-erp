"use server";

import { isIP } from "node:net";
import { calcularCidr } from "@/lib/cidr";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid, tiposEquipamento } from "@/lib/chamados";
import type { TipoEquipamento } from "@/lib/database.types";
import {
  estadosEndereco,
  inteiro,
  isStatusSubrede,
  type EstadoFormularioIpam,
  type TipoInventario,
} from "@/lib/ipam";
import type { StatusEndereco } from "@/lib/ipam.types";

function ler<Campo extends string>(form: FormData, ...campos: Campo[]) {
  return Object.fromEntries(
    campos.map((campo) => {
      const valor = form.get(campo);
      return [campo, typeof valor === "string" ? valor.trim() : ""];
    }),
  ) as Record<Campo, string>;
}

function erroBanco(
  error: { code: string; message: string },
  valores: Record<string, string>,
) {
  let erro = "Não foi possível salvar os dados do IPAM.";
  if (error.code === "23505")
    erro = "Já existe um cadastro com esses dados no mesmo domínio.";
  if (error.code === "23503")
    erro = "Confira se os vínculos pertencem ao mesmo cliente.";
  if (error.code === "42501") erro = "Operação restrita à equipe.";
  if (error.code === "22P02") erro = "Confira o formato do IP, prefixo ou MAC.";
  if (
    error.code === "22023" ||
    (error.code === "23514" && !error.message.includes("check constraint"))
  )
    erro = error.message;
  return { erro, valores };
}

function voltarBloco(id: string): never {
  revalidatePath("/ipam");
  revalidatePath("/ipam/" + id);
  redirect("/ipam/" + id);
}

export async function salvarSubrede(
  cliente: string,
  pai: string | null,
  id: string | null,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(
    form,
    "prefixo",
    "descricao",
    "status",
    "gateway",
    "secao_id",
    "vrf_id",
    "vlan_id",
    "equipamento_id",
    "interface",
    "localizacao",
    "observacoes",
  );
  const {
    prefixo,
    gateway,
    secao_id,
    vrf_id,
    equipamento_id,
    vlan_id,
    status,
  } = valores;
  if (
    !isUuid(cliente) ||
    (pai && !isUuid(pai)) ||
    (id && !isUuid(id)) ||
    [secao_id, vrf_id, equipamento_id, vlan_id].some(
      (valor) => valor && !isUuid(valor),
    )
  )
    return { erro: "Confira o cliente e os vínculos do bloco.", valores };
  const [ip, mascara, extra] = prefixo.split("/");
  const familia = isIP(ip);
  if (
    !familia ||
    extra !== undefined ||
    (mascara !== undefined &&
      inteiro(mascara, 0, familia === 4 ? 32 : 128) === null)
  )
    return { erro: "Informe um prefixo IPv4 ou IPv6 válido.", valores };
  if (gateway && isIP(gateway) !== familia)
    return { erro: "O gateway deve usar a mesma família do prefixo.", valores };
  if (!isStatusSubrede(status))
    return { erro: "Selecione um estado válido.", valores };
  const { data, error } = await supabase.rpc("ipam_salvar_subrede", {
    p_id: id ?? undefined,
    p_dados: {
      ...valores,
      cliente_id: cliente,
      rede_pai_id: pai,
      secao_id: secao_id || null,
      vrf_id: vrf_id || null,
      vlan_id: vlan_id || null,
      equipamento_id: equipamento_id || null,
      gateway: gateway || null,
      status,
    },
  });
  if (error) return erroBanco(error, valores);
  if (!data) return { erro: "O bloco não foi gravado.", valores };
  voltarBloco(data);
}

export async function salvarEndereco(
  subrede: string,
  id: string | null,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(
    form,
    "endereco",
    "hostname",
    "descricao",
    "status",
    "mac_address",
    "responsavel",
    "observacoes",
  );
  if (!isUuid(subrede) || (id && !isUuid(id)) || !isIP(valores.endereco))
    return { erro: "Informe um endereço IPv4 ou IPv6 válido.", valores };
  if (!Object.hasOwn(estadosEndereco, valores.status))
    return { erro: "Selecione um estado válido.", valores };
  const mac = valores.mac_address.replaceAll("-", ":").toLowerCase();
  if (mac && !/^([a-f0-9]{2}:){5}[a-f0-9]{2}$/.test(mac))
    return { erro: "Informe o MAC no formato aa:bb:cc:dd:ee:ff.", valores };
  const { error } = await supabase.rpc("ipam_salvar_endereco", {
    p_subrede: subrede,
    p_id: id ?? undefined,
    p_dados: {
      ...valores,
      mac_address: mac || null,
      status: valores.status as StatusEndereco,
    },
  });
  if (error) return erroBanco(error, valores);
  voltarBloco(subrede);
}

export async function subdividir(
  id: string,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(form, "mascara", "quantidade", "descricao");
  const mascara = inteiro(valores.mascara, 1, 128);
  const quantidade = inteiro(valores.quantidade, 1, 256);
  if (!isUuid(id) || mascara === null || quantidade === null)
    return {
      erro: "Informe o prefixo e uma quantidade de 1 a 256 blocos.",
      valores,
    };
  const args = { p_id: id, p_mascara: mascara, p_quantidade: quantidade };
  if (form.get("operacao") === "alocar") {
    const { error } = await supabase.rpc("ipam_subdividir", {
      ...args,
      p_descricao: valores.descricao,
    });
    if (error) return erroBanco(error, valores);
    voltarBloco(id);
  }
  const { data, error } = await supabase.rpc("ipam_previa", args);
  if (error) return erroBanco(error, valores);
  return { valores, prefixos: data };
}

export async function salvarInventario(
  tabela: TipoInventario,
  cliente: string,
  id: string | null,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(
    form,
    "nome",
    "descricao",
    "ordem",
    "route_distinguisher",
    "tipo",
    "ip_gerencia",
    "ativo",
    "numero",
    "equipamento_id",
    "interface",
  );
  const nome = valores.nome;
  if (
    !isUuid(cliente) ||
    (id && !isUuid(id)) ||
    !nome ||
    Array.from(nome).length > 100
  )
    return {
      erro: "Informe o cliente e um nome de até 100 caracteres.",
      valores,
    };
  let resultado;
  switch (tabela) {
    case "equipamentos": {
      const { tipo, ip_gerencia } = valores;
      if (
        !Object.hasOwn(tiposEquipamento, tipo) ||
        (ip_gerencia && !isIP(ip_gerencia))
      )
        return { erro: "Confira o tipo e o IP de gerência.", valores };
      const dados = {
        nome,
        tipo: tipo as TipoEquipamento,
        ip_gerencia: ip_gerencia || null,
      };
      const recurso = supabase.from("equipamentos");
      resultado = id
        ? await recurso
            .update({ ...dados, ativo: valores.ativo === "on" })
            .eq("id", id)
            .eq("cliente_id", cliente)
            .select("id")
            .maybeSingle()
        : await recurso
            .insert({ ...dados, cliente_id: cliente })
            .select("id")
            .single();
      break;
    }
    case "vlans": {
      const numero = inteiro(valores.numero, 1, 4094);
      const equipamento_id = valores.equipamento_id || null;
      if (numero === null || (equipamento_id && !isUuid(equipamento_id)))
        return {
          erro: "Informe uma VLAN entre 1 e 4094 e confira o equipamento.",
          valores,
        };
      const dados = {
        nome,
        numero,
        equipamento_id,
        interface: valores.interface,
      };
      const recurso = supabase.from("vlans");
      resultado = id
        ? await recurso
            .update(dados)
            .eq("id", id)
            .eq("cliente_id", cliente)
            .select("id")
            .maybeSingle()
        : await recurso
            .insert({ ...dados, cliente_id: cliente })
            .select("id")
            .single();
      break;
    }
    case "secoes_ipam": {
      const ordem = inteiro(valores.ordem, 0, 32767);
      if (ordem === null)
        return { erro: "Informe uma ordem entre 0 e 32.767.", valores };
      const dados = { nome, descricao: valores.descricao, ordem };
      const recurso = supabase.from("secoes_ipam");
      resultado = id
        ? await recurso
            .update(dados)
            .eq("id", id)
            .eq("cliente_id", cliente)
            .select("id")
            .maybeSingle()
        : await recurso
            .insert({ ...dados, cliente_id: cliente })
            .select("id")
            .single();
      break;
    }
    case "vrfs": {
      const dados = {
        nome,
        descricao: valores.descricao,
        route_distinguisher: valores.route_distinguisher,
      };
      const recurso = supabase.from("vrfs");
      resultado = id
        ? await recurso
            .update(dados)
            .eq("id", id)
            .eq("cliente_id", cliente)
            .select("id")
            .maybeSingle()
        : await recurso
            .insert({ ...dados, cliente_id: cliente })
            .select("id")
            .single();
      break;
    }
  }
  if (!resultado?.data || resultado.error)
    return resultado?.error
      ? erroBanco(resultado.error, valores)
      : { erro: "Cadastro indisponível neste cliente.", valores };
  const destino =
    "/ipam/inventario?" + new URLSearchParams({ cliente, tipo: tabela });
  revalidatePath("/ipam");
  revalidatePath("/ipam/inventario");
  redirect(destino);
}

export async function gerarVlans(
  cliente: string,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(form, "inicio", "fim", "nome", "equipamento_id");
  const inicio = inteiro(valores.inicio, 1, 4094);
  const fim = inteiro(valores.fim, 1, 4094);
  const equipamento = valores.equipamento_id || undefined;
  if (
    !isUuid(cliente) ||
    inicio === null ||
    fim === null ||
    (equipamento && !isUuid(equipamento))
  )
    return { erro: "Confira o intervalo de VLANs e o equipamento.", valores };
  const { data, error } = await supabase.rpc("ipam_vlan_lote", {
    p_cliente: cliente,
    p_inicio: inicio,
    p_fim: fim,
    p_nome: valores.nome,
    p_equipamento: equipamento,
  });
  if (error) return erroBanco(error, valores);
  revalidatePath("/ipam/inventario");
  return { mensagem: data === 1 ? "1 VLAN criada." : data + " VLANs criadas." };
}

export async function criarBlocoPainel(
  voltar: string,
  _: EstadoFormularioIpam,
  form: FormData,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  const valores = ler(
    form,
    "cliente",
    "prefixo",
    "secao_id",
    "vrf_id",
    "vlan_id",
    "descricao",
    "fatiar",
  );
  const { cliente, prefixo, secao_id, vrf_id, vlan_id, descricao } = valores;
  const calculo = calcularCidr(prefixo);
  const fatiar = valores.fatiar === "on";
  if (
    !isUuid(cliente) ||
    [secao_id, vrf_id, vlan_id].some((id) => id && !isUuid(id))
  )
    return { erro: "Confira o cliente e os vínculos do bloco.", valores };
  if (!calculo || descricao.length > 200)
    return { erro: "Confira o prefixo CIDR e a finalidade.", valores };
  if (fatiar && (calculo.fatias < 2 || calculo.fatias > 256))
    return {
      erro: "O fatiamento em /24 aceita blocos IPv4 de /16 a /23.",
      valores,
    };
  const { error, data } = await supabase.rpc("ipam_criar_bloco", {
    p_dados: {
      cliente_id: cliente,
      prefixo: calculo.cidr,
      secao_id: secao_id || null,
      vrf_id: vrf_id || null,
      vlan_id: vlan_id || null,
      descricao,
    },
    p_fatiar: fatiar,
  });
  if (error) return erroBanco(error, valores);
  if (!data) return { erro: "O bloco não foi gravado.", valores };
  revalidatePath("/ipam");
  const destino = new URL(
    voltar.startsWith("/ipam?") ? voltar : "/ipam",
    "http://localhost",
  );
  destino.searchParams.set("inspecionar", data);
  redirect(destino.pathname + destino.search);
}

export async function arquivarBlocoPainel(
  id: string,
  _: EstadoFormularioIpam,
): Promise<EstadoFormularioIpam> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id)) return { erro: "Bloco inválido." };
  const { error } = await supabase.rpc("ipam_arquivar", { p_id: id });
  if (error) return erroBanco(error, {});
  revalidatePath("/ipam");
  revalidatePath("/ipam/" + id);
  return { mensagem: "Bloco desativado." };
}
