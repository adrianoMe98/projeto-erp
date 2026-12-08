import json
import runpy
import unittest
from pathlib import Path

conciliar = runpy.run_path(str(Path(__file__).parents[1] / "planejar-importacao.py"))["conciliar"]


def registro(modelo, chave, **campos):
    return {"model": modelo, "pk": chave, "fields": campos}


class PlanejarImportacaoTest(unittest.TestCase):
    def setUp(self):
        self.fixture = [
            registro("gestao.cliente", 1, cpf="documento-confidencial"),
            registro("gestao.cliente", 2),
            registro("gestao.financeirocliente", 11, cliente=1),
            registro("gestao.pagamento", 1, cliente=1, valor="23.40", status="A"),
            registro("gestao.pagamento", 2, cliente=1, valor="0.61", status="A"),
            registro("gestao.pagamento", 3, cliente=2, valor="12.00", status="A"),
            registro("gestao.contrato", 1, cliente=1, arquivo_pdf="privado/arquivo.pdf"),
            registro("auth.user", 1, email="teste@example.test", password="hash-confidencial"),
            registro("auth.user", 2, email="TESTE@example.test"),
            registro("auth.user", 3, email="", is_active=False),
            registro("portal.perfilcliente", 9, usuario=1, cliente=1),
            registro("helpdesk.ticket", 7, cliente=88, descricao="corpo-confidencial"),
            registro("helpdesk.apontamento", 4, ticket=7),
        ]

    def test_uuid_estavel_independente_da_ordem(self):
        relatorio = conciliar(self.fixture, "legado")
        self.assertEqual(relatorio, conciliar(list(reversed(self.fixture)), "legado"))
        mapa = {(item["modelo"], item["django_id"]): item["uuids"] for item in relatorio["ids"]}
        cliente_uuid = mapa["gestao.cliente", "1"]["clientes"]
        self.assertEqual(mapa["gestao.cliente", "1"]["dados_contratuais"], cliente_uuid)
        self.assertEqual(
            mapa["gestao.financeirocliente", "11"]["financeiro_clientes"], cliente_uuid
        )
        self.assertNotEqual(mapa["gestao.pagamento", "1"]["pagamentos"], cliente_uuid)
        self.assertNotEqual(relatorio["ids"], conciliar(self.fixture, "outro-legado")["ids"])

    def test_concilia_sem_exportar_dados_pessoais_segredos_ou_caminhos(self):
        relatorio = conciliar(self.fixture, "legado")
        self.assertEqual(relatorio["contas"]["email_ambiguo"], 2)
        self.assertEqual(relatorio["contas"]["email_ausente_ou_invalido"], 1)
        self.assertEqual(relatorio["contas"]["inativas"], 1)
        self.assertEqual(relatorio["anexos"]["pdfs_referenciados"], 1)
        self.assertEqual(
            relatorio["pagamentos_por_status"]["A"], {"registros": 3, "valor": "36.01"}
        )
        for proibido in ("confidencial", "teste@example.test", "arquivo.pdf"):
            self.assertNotIn(proibido, json.dumps(relatorio))
        for modelo in ("auth.user", "portal.perfilcliente"):
            self.assertTrue(
                all(not linha["uuids"] for linha in relatorio["ids"] if linha["modelo"] == modelo)
            )

    def test_fk_ausente_pk_duplicada_e_vinculo_de_outra_empresa(self):
        fixture = [
            *self.fixture,
            registro("gestao.pagamento", 2, cliente=1, valor="0.61", status="A"),
            registro("infraestrutura.equipamento", 20, cliente=2),
            registro("helpdesk.ticket", 8, cliente=1, equipamento=20),
            registro(
                "pagamentos.pixcharge",
                "a0210000-0000-4000-8000-000000000001",
                cliente=1,
                pagamento=3,
                valor="1.00",
                provider="simulator",
            ),
        ]
        relatorio = conciliar(fixture, "legado")
        self.assertEqual(relatorio["entidades"]["gestao.pagamento"]["invalidos"], 2)
        self.assertEqual(relatorio["entidades"]["helpdesk.ticket"]["invalidos"], 2)
        self.assertEqual(relatorio["entidades"]["helpdesk.apontamento"]["revisar"], 1)
        pix = next(item for item in relatorio["ids"] if item["modelo"] == "pagamentos.pixcharge")
        self.assertEqual(
            set(pix["pendencias"]), {"cliente_divergente:pagamento", "valor_do_pix_divergente"}
        )
        self.assertEqual(pix["uuids"], {})


if __name__ == "__main__":
    unittest.main()
