#!/usr/bin/env python3
"""Concilia uma fixture Django local e propõe IDs, sem conectar ao Supabase."""

import argparse
import json
import re
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

CLIENTE = "gestao.cliente"
EQUIPAMENTO = "infraestrutura.equipamento"
SUBREDE = "infraestrutura.subrede"
PAGAMENTO = "gestao.pagamento"
USUARIO = "auth.user"
ALVOS = {
    CLIENTE: ("clientes", "dados_contratuais"),
    "gestao.financeirocliente": ("financeiro_clientes",),
    "gestao.modelocontrato": ("modelos_contrato",),
    "gestao.contrato": ("contratos",),
    PAGAMENTO: ("pagamentos",),
    "helpdesk.ticket": ("chamados",),
    "helpdesk.apontamento": ("apontamentos",),
    EQUIPAMENTO: ("equipamentos",),
    "infraestrutura.secaoipam": ("secoes_ipam",),
    "infraestrutura.vrf": ("vrfs",),
    "infraestrutura.vlan": ("vlans",),
    SUBREDE: ("subredes",),
    "infraestrutura.enderecoip": ("enderecos_ip",),
    "infraestrutura.historicoipam": ("historico_ipam",),
    "infraestrutura.geradorvlanlote": (),
    "cgnat.cgnatplan": ("cgnat_planos",),
    "cgnat.cgnatgeneration": ("cgnat_geracoes",),
    "pagamentos.pixcharge": ("pix_cobrancas",),
    "pagamentos.pixwebhookevent": ("pix_eventos",),
    USUARIO: ("auth.users",),
    "portal.perfilcliente": ("perfis",),
}
# Campos opcionais recebem o sufixo '?'. dumpdata deve usar chaves primárias.
VINCULOS = {
    modelo: {"cliente": CLIENTE}
    for modelo in (
        "gestao.financeirocliente",
        "gestao.contrato",
        PAGAMENTO,
        "helpdesk.ticket",
        EQUIPAMENTO,
        "infraestrutura.secaoipam",
        "infraestrutura.vrf",
        "infraestrutura.vlan",
        SUBREDE,
        "infraestrutura.historicoipam",
        "infraestrutura.geradorvlanlote",
        "cgnat.cgnatplan",
        "pagamentos.pixcharge",
        "portal.perfilcliente",
    )
}
VINCULOS["gestao.contrato"]["modelo?"] = "gestao.modelocontrato"
VINCULOS["helpdesk.ticket"]["equipamento?"] = EQUIPAMENTO
VINCULOS["helpdesk.apontamento"] = {"ticket": "helpdesk.ticket"}
VINCULOS["infraestrutura.vlan"]["equipamento_origem?"] = EQUIPAMENTO
VINCULOS["infraestrutura.geradorvlanlote"]["equipamento_origem"] = EQUIPAMENTO
VINCULOS[SUBREDE].update(
    {
        "secao?": "infraestrutura.secaoipam",
        "vrf?": "infraestrutura.vrf",
        "rede_pai?": SUBREDE,
        "equipamento?": EQUIPAMENTO,
        "vlan?": "infraestrutura.vlan",
    }
)
VINCULOS["infraestrutura.enderecoip"] = {"subrede": SUBREDE}
VINCULOS["infraestrutura.historicoipam"]["usuario?"] = USUARIO
VINCULOS["cgnat.cgnatgeneration"] = {"plan": "cgnat.cgnatplan", "created_by?": USUARIO}
VINCULOS["pagamentos.pixcharge"]["pagamento?"] = PAGAMENTO
VINCULOS["pagamentos.pixwebhookevent"] = {"charge": "pagamentos.pixcharge"}
VINCULOS["portal.perfilcliente"]["usuario"] = USUARIO

REVISOES = {
    USUARIO: "provisionar_auth",
    "portal.perfilcliente": "vincular_novo_uuid_auth",
    "infraestrutura.geradorvlanlote": "revisar_rascunho_de_lote",
    "infraestrutura.historicoipam": "reconciliar_objeto_ator_e_detalhes",
    "gestao.modelocontrato": "converter_variaveis_da_minuta",
    "cgnat.cgnatgeneration": "reconciliar_snapshot_script_e_hash",
    "pagamentos.pixwebhookevent": "reconciliar_evento_sem_reprocessar",
}


def pk(valor):
    if type(valor) is int and valor > 0:
        return str(valor)
    if not isinstance(valor, str):
        raise ValueError
    if re.fullmatch(r"[1-9][0-9]*", valor):
        return valor
    return str(UUID(valor))


def valor_monetario(valor):
    try:
        numero = Decimal(str(valor))
    except InvalidOperation:
        return None
    if (
        numero.is_finite()
        and Decimal("0.01") <= numero <= Decimal("99999999.99")
        and numero == numero.quantize(Decimal("0.01"))
    ):
        return numero
    return None


def inventario(fixture):
    if not isinstance(fixture, list):
        raise ValueError("Esperada uma lista JSON do Django dumpdata.")
    linhas, outros = defaultdict(list), Counter()
    for numero, item in enumerate(fixture, 1):
        if not isinstance(item, dict) or not isinstance(item.get("fields"), dict):
            raise ValueError(f"Linha {numero}: registro Django inválido.")
        modelo = item.get("model")
        if not isinstance(modelo, str) or not re.fullmatch(r"[a-z0-9_]+\.[a-z0-9_]+", modelo):
            raise ValueError(f"Linha {numero}: modelo Django inválido.")
        if modelo not in ALVOS:
            outros[modelo] += 1
            continue
        try:
            chave = pk(item.get("pk"))
        except ValueError:
            raise ValueError(f"Linha {numero}: chave primária inteira ou UUID inválida.") from None
        linhas[modelo, chave].append(item["fields"])
    return linhas, outros


def conciliar(fixture, origem):
    linhas, outros = inventario(fixture)
    namespace = uuid5(NAMESPACE_URL, "urn:erp:importacao:django:" + origem)
    contagens = {
        modelo: dict(origem=0, mapeados=0, revisar=0, invalidos=0, supabase=alvos)
        for modelo, alvos in ALVOS.items()
    }
    contas = Counter()
    anexos = Counter()
    financeiro = {estado: {"registros": 0, "valor": Decimal(0)} for estado in ("A", "P", "T")}
    emails = Counter(
        campos.get("email", "").strip().casefold()
        for (modelo, _), registros in linhas.items()
        if modelo == USUARIO
        for campos in registros
        if isinstance(campos.get("email"), str)
    )
    mapa, dependencias = {}, {}
    for (modelo, chave), registros in sorted(linhas.items()):
        contagens[modelo]["origem"] += len(registros)
        conta = modelo == USUARIO
        if conta:
            contas["registros"] += len(registros)
        if modelo == "gestao.contrato":
            anexos["pdfs_referenciados"] += sum(
                bool(campos.get("arquivo_pdf")) for campos in registros
            )
        if len(registros) != 1:
            mapa[modelo, chave] = dict(pendencias=["pk_duplicada"], estado="invalidos")
            continue
        campos = registros[0]
        pendencias = []
        invalidos = []
        destinos = {}
        for campo, alvo in VINCULOS.get(modelo, {}).items():
            nome = campo.rstrip("?")
            valor = campos.get(nome)
            if campo.endswith("?") and valor is None:
                continue
            try:
                destino = (alvo, pk(valor))
            except ValueError:
                invalidos.append(f"fk_invalida:{nome}")
                continue
            referencia = linhas.get(destino, [])
            if len(referencia) != 1:
                invalidos.append(f"fk_ausente_ou_ambigua:{nome}")
                continue
            destinos[nome] = destino
            alvo_cliente = referencia[0].get("cliente")
            if (
                campos.get("cliente") is not None
                and alvo_cliente is not None
                and str(campos["cliente"]) != str(alvo_cliente)
            ):
                invalidos.append(f"cliente_divergente:{nome}")
        dependencias[modelo, chave] = destinos.values()
        if modelo in REVISOES:
            pendencias.append(REVISOES[modelo])
        if conta:
            email = campos.get("email")
            normalizado = email.strip().casefold() if isinstance(email, str) else ""
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalizado):
                contas["email_ausente_ou_invalido"] += 1
                pendencias.append("email_ausente_ou_invalido")
            elif emails[normalizado] > 1:
                contas["email_ambiguo"] += 1
                pendencias.append("email_ambiguo")
            if campos.get("is_active") is False:
                contas["inativas"] += 1
        if modelo == "gestao.contrato" and campos.get("arquivo_pdf"):
            pendencias.append("conferir_pdf_e_sha256")
        if modelo == PAGAMENTO:
            valor = valor_monetario(campos.get("valor"))
            estado = campos.get("status")
            if valor is None or not isinstance(estado, str) or estado not in financeiro:
                invalidos.append("valor_ou_status_invalido")
            else:
                financeiro[estado]["registros"] += 1
                financeiro[estado]["valor"] += valor
                if (estado == "P") != bool(campos.get("data_pagamento")):
                    invalidos.append("data_pagamento_incoerente")
        if modelo == "pagamentos.pixcharge":
            if "pagamento" not in destinos:
                pendencias.append("cobranca_sem_lancamento")
            else:
                valor = valor_monetario(campos.get("valor"))
                pagamento = linhas[destinos["pagamento"]][0]
                if valor is None or valor != valor_monetario(pagamento.get("valor")):
                    invalidos.append("valor_do_pix_divergente")
            if campos.get("provider") != "simulator":
                pendencias.append("revisar_provedor_pix")
        estado = "invalidos" if invalidos else "revisar" if pendencias else "mapeados"
        mapa[modelo, chave] = dict(pendencias=invalidos + pendencias, estado=estado)
    # Propaga o estado das dependências sem bloquear por ordem da fixture.
    reverso = defaultdict(list)
    for chave, destinos in dependencias.items():
        for destino in destinos:
            reverso[destino].append(chave)
    fila = [chave for chave, item in mapa.items() if item["estado"] != "mapeados"]
    for bloqueio in fila:
        for chave in reverso[bloqueio]:
            if mapa[chave]["estado"] == "mapeados":
                mapa[chave]["estado"] = "revisar"
                mapa[chave]["pendencias"].append("dependencia_pendente")
                fila.append(chave)
    ids = []
    for (modelo, chave), item in mapa.items():
        contagens[modelo][item["estado"]] += len(linhas[modelo, chave])
        alvos = ALVOS[modelo]
        uuids = {}
        if item["estado"] != "invalidos" and modelo not in (USUARIO, "portal.perfilcliente"):
            for alvo in alvos:
                if alvo == "financeiro_clientes":
                    chave_cliente = pk(linhas[modelo, chave][0]["cliente"])
                    uuids[alvo] = str(uuid5(namespace, f"{CLIENTE}:{chave_cliente}"))
                else:
                    uuids[alvo] = str(uuid5(namespace, f"{modelo}:{chave}"))
        ids.append(dict(modelo=modelo, django_id=chave, uuids=uuids, **item))
    for totais in financeiro.values():
        totais["valor"] = format(totais["valor"], ".2f")
    return dict(
        modo="simulacao",
        origem=origem,
        entidades=contagens,
        outros_modelos=dict(outros),
        pagamentos_por_status=financeiro,
        contas=dict(contas),
        anexos=dict(anexos),
        ids=ids,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixture", type=Path)
    parser.add_argument(
        "--origem", required=True, help="Identificador estável do legado, sem segredos."
    )
    args = parser.parse_args()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", args.origem):
        parser.error("Use de 1 a 64 letras ASCII, números, hífens ou sublinhados em --origem.")
    try:
        with args.fixture.open(encoding="utf-8") as arquivo:
            relatorio = conciliar(json.load(arquivo), args.origem)
    except (OSError, ValueError) as erro:
        parser.error(str(erro))
    print(json.dumps(relatorio, ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
