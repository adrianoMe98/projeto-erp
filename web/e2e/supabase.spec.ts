import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { limitePdf } from "../src/lib/financeiro";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Use scripts/test-supabase.mjs contra o stack local.");
const admin = createClient(url, process.env.SUPABASE_TEST_SERVICE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const suffix = randomUUID().slice(0, 8);
const password = randomBytes(24).toString("base64url");
const users: string[] = [];
const clients: string[] = [];
const teamEmail = `team-${suffix}@example.test`;
const customerEmail = `customer-${suffix}@example.test`;
const otherCustomerEmail = `customer-other-${suffix}@example.test`;
const operatorEmail = `operator-${suffix}@example.test`;
const invitedEmail = `invite-${suffix}@example.test`;
const pendingEmail = `pending-${suffix}@example.test`;
const nomeModeloFinanceiro = "Consultoria " + randomUUID();
const bucketContratos = "contratos-assinados";
const companyA = `Empresa A ${suffix}`;
const companyB = `Empresa B ${suffix}`;
function cnpj() {
  return `${Date.now().toString().slice(-10)}${Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0")}`;
}

test.beforeAll(async () => {
  for (const name of [companyA, companyB]) {
    const { data, error } = await admin
      .from("clientes")
      .insert({
        nome_fantasia: name,
        cnpj: cnpj(),
        contato_principal: "Responsável",
      })
      .select("id")
      .single();
    if (error) throw error;
    clients.push(data.id);
  }
  for (const [email, papel, cliente_id] of [
    [teamEmail, "admin", null],
    [customerEmail, "cliente", clients[0]],
    [otherCustomerEmail, "cliente", clients[1]],
    [pendingEmail, null, null],
    [operatorEmail, null, null],
  ] as const) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    users.push(data.user.id);
    if (papel) {
      const { error: profileError } = await admin
        .from("perfis")
        .insert({ id: data.user.id, nome: email, papel, cliente_id });
      if (profileError) throw profileError;
    }
  }
});
test.afterAll(async () => {
  for (const id of users) await admin.auth.admin.deleteUser(id);
  if (clients.length) {
    const contratos = await admin
      .from("contratos")
      .select("id,cliente_id")
      .in("cliente_id", clients);
    if (contratos.error) throw contratos.error;
    for (const contrato of contratos.data) {
      const pasta = contrato.cliente_id + "/" + contrato.id;
      const bucket = admin.storage.from(bucketContratos);
      const arquivos = await bucket.list(pasta);
      if (arquivos.error) throw arquivos.error;
      if (arquivos.data.length) {
        const removidos = await bucket.remove(
          arquivos.data.map(({ name }) => pasta + "/" + name),
        );
        if (removidos.error) throw removidos.error;
      }
    }
    const pix = await admin
      .from("pix_cobrancas")
      .select("id")
      .in("cliente_id", clients);
    if (pix.error) throw pix.error;
    if (pix.data.length) {
      const eventos = await admin
        .from("pix_eventos")
        .delete()
        .in(
          "cobranca_id",
          pix.data.map(({ id }) => id),
        );
      if (eventos.error) throw eventos.error;
    }
    for (const tabela of [
      "pix_cobrancas",
      "cgnat_geracoes",
      "cgnat_planos",
      "historico_ipam",
      "enderecos_ip",
      "subredes",
      "vlans",
      "secoes_ipam",
      "vrfs",
      "chamados",
      "equipamentos",
      "contratos",
      "pagamentos",
      "financeiro_clientes",
      "financeiro_despesas",
      "dados_contratuais",
    ]) {
      const resultado = await admin
        .from(tabela)
        .delete()
        .in("cliente_id", clients);
      if (resultado.error) throw resultado.error;
    }
    const { error } = await admin.from("clientes").delete().in("id", clients);
    if (error) throw error;
    const modelos = await admin
      .from("modelos_contrato")
      .delete()
      .eq("nome", nomeModeloFinanceiro);
    if (modelos.error) throw modelos.error;
  }
});
async function login(page: Page, email: string, senha = password) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: /Entrar na plataforma/ }).click();
}

async function equipeApi(email = teamEmail) {
  const equipe = createClient(
    url,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const sessao = await equipe.auth.signInWithPassword({
    email,
    password,
  });
  if (sessao.error) throw sessao.error;
  return equipe;
}

test("equipe autentica, cria, encontra e edita um cadastro", async ({
  page,
}, testInfo) => {
  await login(page, teamEmail);
  await expect(
    page.getByRole("heading", { name: "Seus clientes, em um só lugar." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "+ Novo cliente" }).click();
  const documento = cnpj();
  await page.getByLabel("Nome fantasia").fill(`Novo ${suffix}`);
  await page.getByLabel("CNPJ").fill(documento);
  await page.getByLabel("Contato principal").fill("Responsável novo");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(page).toHaveURL(/\/clientes$/);
  const { data } = await admin
    .from("clientes")
    .select("id")
    .eq("cnpj", documento)
    .single();
  if (data) clients.push(data.id);
  await page.getByLabel("Buscar por nome").fill(`Novo ${suffix}`);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("link", { name: "Editar →" }).click();
  await page.getByLabel("Nome fantasia").fill(`Atualizado ${suffix}`);
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByLabel("Buscar por nome").fill(`Atualizado ${suffix}`);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(
    page.getByText(`Atualizado ${suffix}`, { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("carteira.png"),
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/clientes");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/chamados/novo");
  await expect(page).toHaveURL(/\/login$/);
});

test("cliente só consulta sua empresa e não acessa criação ou edição", async ({
  page,
}, testInfo) => {
  await login(page, customerEmail);
  await expect(page.getByText(companyA, { exact: true })).toBeVisible();
  await expect(page.getByText(companyB, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Novo cliente/ })).toHaveCount(0);
  await page.goto("/clientes/novo");
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(`/clientes/${clients[1]}/editar`);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByText(companyA, { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("cliente-escuro.png"),
    fullPage: true,
    caret: "initial",
  });
});

test("conta autenticada sem perfil recebe acesso pendente", async ({
  page,
}) => {
  await login(page, pendingEmail);
  await expect(
    page.getByRole("heading", { name: "Sua conta está criada." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/acesso-pendente$/);
  await page.goto("/chamados");
  await expect(page).toHaveURL(/\/acesso-pendente$/);
});

test("cliente abre chamado e equipe vincula equipamento, pausa o relógio e registra horas", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const titulo = "Falha intermitente " + suffix;
  const atividade = "Diagnóstico da conexão de teste";
  await login(page, customerEmail);
  await page.getByRole("link", { name: "Chamados", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Meus chamados" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "+ Novo chamado" }).click();
  await page.getByLabel("Título", { exact: true }).fill(titulo);
  await page
    .getByLabel("Descrição do chamado")
    .fill("A conexão cai durante o atendimento.");
  await page.getByRole("button", { name: "Registrar chamado" }).click();
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  await expect(page.getByText("Aberto", { exact: true })).toBeVisible();
  const urlChamado = page.url();

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(urlChamado);
  await page.getByRole("link", { name: "Cadastrar equipamento" }).click();
  await page.getByLabel("Nome do equipamento").fill("Roteador do cliente");
  await page.getByLabel("Tipo", { exact: true }).selectOption("R");
  await page.getByLabel("IP de gerência (opcional)").fill("2001:db8::1");
  await page.getByRole("button", { name: "Salvar equipamento" }).click();
  await expect(page).toHaveURL(urlChamado);
  await page
    .getByLabel("Equipamento", { exact: true })
    .selectOption({ label: "Roteador do cliente" });
  await page.clock.setFixedTime(new Date("2020-01-01T00:00:00Z"));
  await page.getByLabel("Estado", { exact: true }).selectOption("E");
  await page.getByRole("button", { name: "Salvar chamado" }).click();
  await expect(page.getByText("Rodando", { exact: true })).toBeVisible();
  const cronometro = page.locator(".helpdesk-cronometro strong");
  const leituraInicial = await cronometro.textContent();
  if (!leituraInicial) throw new Error("O cronômetro deve exibir uma leitura.");
  await expect(cronometro).not.toHaveText(leituraInicial);
  await page.getByLabel("Estado", { exact: true }).selectOption("G");
  await page.getByRole("button", { name: "Salvar chamado" }).click();
  await expect(page.getByText("Pausado", { exact: true })).toBeVisible();
  const tempoPausado = await cronometro.textContent();
  await page.reload();
  await expect(page.getByText("Pausado", { exact: true })).toBeVisible();
  if (!tempoPausado)
    throw new Error("O cronômetro deve exibir o tempo pausado.");
  await expect(cronometro).toHaveText(tempoPausado);
  await page.getByLabel("Atividade realizada").fill(atividade);
  await page.getByLabel("Tempo gasto (horas)").fill("1,25");
  await page.getByRole("button", { name: "Registrar horas" }).click();
  await expect(page.getByText(atividade, { exact: true })).toBeVisible();
  await expect(page.getByText("8,75 h", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, customerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(urlChamado);
  await expect(
    page.getByText("Aguardando cliente", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("8,75 h", { exact: true })).toBeVisible();
  await expect(page.getByText(atividade, { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Salvar chamado" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, otherCustomerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/chamados");
  await expect(page.getByRole("link", { name: titulo })).toHaveCount(0);
  await page.goto(urlChamado);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
});

test("duas conclusões concorrentes geram um único apontamento em PostgreSQL", async () => {
  const { data: chamado, error } = await admin
    .from("chamados")
    .insert({
      cliente_id: clients[0],
      titulo: "Conclusão concorrente " + suffix,
      descricao: "Cronômetro pausado com uma hora acumulada.",
      status: "G",
      tempo_acumulado_segundos: 3600,
    })
    .select("id")
    .single();
  if (error) throw error;

  const equipes = await Promise.all([equipeApi(), equipeApi()]);
  const conclusoes = await Promise.all(
    equipes.map((equipe) =>
      equipe
        .from("chamados")
        .update({ status: "C" })
        .eq("id", chamado.id)
        .select("status")
        .single(),
    ),
  );
  for (const conclusao of conclusoes) {
    if (conclusao.error) throw conclusao.error;
    expect(conclusao.data.status).toBe("C");
  }
  const apontamentos = await equipes[0]
    .from("apontamentos")
    .select("origem,tempo_gasto")
    .eq("chamado_id", chamado.id);
  if (apontamentos.error) throw apontamentos.error;
  expect(apontamentos.data).toEqual([{ origem: "cronometro", tempo_gasto: 1 }]);
});

test("equipe cria inventário, subdivide IPv6 e documenta IP com consulta isolada do cliente", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const inventario = "/ipam/inventario?cliente=" + clients[0];
  const secao = "Backbone " + suffix;
  const vrf = "Transporte " + suffix;
  const hostname = "onu-" + suffix;
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(inventario + "&tipo=secoes_ipam");
  await page.getByLabel("Nome", { exact: true }).fill(secao);
  await page.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(page.getByRole("cell", { name: secao })).toBeVisible();
  await page.getByRole("link", { name: "VRFs", exact: true }).click();
  await page.getByLabel("Route Distinguisher").fill("65000:32");
  await page.getByLabel("Nome", { exact: true }).fill(vrf);
  await page.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(page.getByRole("cell", { name: vrf })).toBeVisible();
  await page.getByRole("link", { name: "VLANs", exact: true }).click();
  await page.getByLabel("VLAN inicial").fill("300");
  await page.getByLabel("VLAN final").fill("302");
  await page.getByLabel("Nome base").fill("Fibra");
  await page.getByRole("button", { name: "Gerar VLANs", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("3 VLANs criadas.");

  await page.goto("/ipam/bloco?cliente=" + clients[0]);
  await page.getByLabel("Prefixo", { exact: true }).fill("2001:db8::/32");
  await page.getByLabel("Estado", { exact: true }).selectOption("C");
  await page
    .getByLabel("Seção", { exact: true })
    .selectOption({ label: secao });
  await page.getByLabel("VRF", { exact: true }).selectOption({ label: vrf });
  await page
    .getByLabel("VLAN", { exact: true })
    .selectOption({ label: "300 · Fibra-300" });
  await page.getByRole("button", { name: "Salvar bloco" }).click();
  await expect(
    page.getByRole("heading", { name: "2001:db8::/32" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Subdividir", exact: true }).click();
  await page.getByLabel("Novo prefixo (/)").fill("48");
  await page.getByLabel("Quantidade de blocos").fill("2");
  await page.getByRole("button", { name: "Ver prévia" }).click();
  await expect(
    page.getByRole("status").getByText("2001:db8::/48", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Alocar blocos" }).click();
  await expect(page.getByText("Subdivisão", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "2001:db8::/48", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "2001:db8::/48" }),
  ).toBeVisible();
  const detalhe = page.url();
  await page.getByRole("link", { name: "+ Endereço IP" }).click();
  await expect(page.getByLabel("Endereço IP", { exact: true })).toHaveValue(
    "2001:db8::",
  );
  await page.getByLabel("Endereço IP", { exact: true }).fill("2001:db8::1");
  await page.getByLabel("Hostname", { exact: true }).fill(hostname);
  await page.getByLabel("Endereço MAC").fill("02-12-34-56-78-9a");
  await page.getByRole("button", { name: "Salvar endereço" }).click();
  await expect(page).toHaveURL(detalhe);
  await expect(page.getByRole("cell", { name: hostname })).toBeVisible();

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, customerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.getByRole("link", { name: "IPAM", exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Prefixo, IP ou nome", exact: true })
    .fill(hostname);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await page.getByRole("link", { name: "2001:db8::/48", exact: true }).click();
  const gaveta = page.getByRole("dialog");
  await expect(gaveta.getByRole("cell", { name: hostname })).toBeVisible();
  await expect(gaveta.getByRole("link", { name: /Reservar/ })).toHaveCount(0);
  await page.goto(detalhe + "/subdividir");
  await expect(page).toHaveURL(/\/clientes$/);

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, otherCustomerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(detalhe);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
});

test("alocações concorrentes usam blocos distintos e preservam o histórico no PostgreSQL", async () => {
  const [primeira, segunda] = await Promise.all([equipeApi(), equipeApi()]);
  const raiz = await primeira.rpc("ipam_salvar_subrede", {
    p_dados: {
      cliente_id: clients[0],
      prefixo: "198.51.100.0/31",
      descricao: "Concorrência " + suffix,
      status: "C",
    },
  });
  if (raiz.error) throw raiz.error;
  const args = { p_id: raiz.data, p_mascara: 32, p_quantidade: 1 };
  const resultados = await Promise.all(
    [primeira, segunda].map((equipe) => equipe.rpc("ipam_subdividir", args)),
  );
  for (const resultado of resultados)
    if (resultado.error) throw resultado.error;
  expect(resultados.flatMap((resultado) => resultado.data).sort()).toEqual([
    "198.51.100.0/32",
    "198.51.100.1/32",
  ]);
  const esgotado = await primeira.rpc("ipam_subdividir", args);
  expect(esgotado.error?.code).toBe("22023");
  const historico = await primeira
    .from("historico_ipam")
    .select("id")
    .eq("subrede_id", raiz.data)
    .eq("acao", "SPLIT");
  if (historico.error) throw historico.error;
  expect(historico.data).toHaveLength(2);
});

test("painel IPAM alterna tema, cria sub-redes, mostra mapa e reserva IP", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const prefixo = "172.28.240.0/23";
  const filho = "172.28.240.0/24";
  const enlace = "172.28.240.0/31";
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/ipam?cliente=" + clients[0]);
  await expect(
    page.getByRole("heading", { name: "Infraestrutura e IPAM" }),
  ).toBeVisible();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Recolher ou expandir menu" }).click();
  await expect(html).toHaveAttribute("data-sidebar", "mini");

  await page.getByRole("link", { name: "Novo bloco" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Prefixo CIDR").fill("172.28.240.15/23");
  await expect(modal.getByText("172.28.240.0", { exact: true })).toBeVisible();
  await modal.getByLabel("Finalidade").fill("Fatiamento " + suffix);
  await modal.getByRole("switch").check();
  await expect(modal.getByText("2 sub-redes /24 serão geradas")).toBeVisible();
  await modal.getByRole("button", { name: "Salvar bloco" }).click();
  await expect(
    modal.getByRole("heading", { name: "Detalhes do bloco " + prefixo }),
  ).toBeVisible();
  await modal.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(page).toHaveURL(/\/ipam\?cliente=[^&]+$/);

  const { data: redes, error } = await admin
    .from("subredes")
    .select("id,prefixo,rede_pai_id")
    .eq("cliente_id", clients[0])
    .in("prefixo", [prefixo, filho, "172.28.241.0/24"]);
  if (error) throw error;
  expect(redes).toHaveLength(3);
  const pai = redes.find((item) => item.prefixo === filho);
  if (!pai) throw new Error("A divisão não gerou o bloco esperado.");
  const equipe = await equipeApi();
  const novo = await equipe.rpc("ipam_salvar_subrede", {
    p_dados: {
      cliente_id: clients[0],
      rede_pai_id: pai.id,
      prefixo: enlace,
      descricao: "Enlace " + suffix,
    },
  });
  if (novo.error) throw novo.error;
  await page.reload();
  await page.getByRole("button", { name: "Recolher " + filho }).click();
  await expect(
    page.getByRole("link", { name: enlace, exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Expandir " + filho }).click();
  const gap = page.getByRole("row").filter({ hasText: "172.28.240.4/30" });
  await expect(gap).toBeVisible();
  await expect(gap.getByRole("link", { name: "Alocar aqui" })).toHaveAttribute(
    "href",
    /prefixo=172.28.240.4%2F30/,
  );
  await page.getByRole("link", { name: "Mapa", exact: true }).click();
  await expect(page.locator(".ipam-mapa-grade li")).toHaveCount(256);
  await page.getByRole("link", { name: "Árvore", exact: true }).click();
  await page.getByRole("link", { name: "Inspecionar " + enlace }).click();
  await modal.getByRole("button", { name: "Livres", exact: true }).click();
  await modal
    .getByRole("link", { name: "Reservar 172.28.240.1", exact: true })
    .click();
  await expect(page.getByLabel("Endereço IP", { exact: true })).toHaveValue(
    "172.28.240.1",
  );
  await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("R");
  await page.getByRole("button", { name: "Salvar endereço" }).click();
  await expect(
    page
      .getByRole("region", { name: "Endereços cadastrados" })
      .getByRole("cell", { name: "172.28.240.1", exact: true }),
  ).toBeVisible();

  await page.goto("/ipam?cliente=" + clients[0]);
  await page.getByRole("button", { name: "Desativar " + enlace }).click();
  await modal.getByRole("button", { name: "Desativar bloco" }).click();
  await expect(
    modal.getByRole("heading", { name: "Bloco desativado." }),
  ).toBeVisible();
  await modal
    .getByRole("button", { name: "Fechar", exact: true })
    .first()
    .click();
  await expect(
    page
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: enlace, exact: true }) }),
  ).toContainText("Desativada");

  await page.keyboard.press("Control+k");
  const busca = page.getByRole("dialog", { name: "Buscar IP ou bloco" });
  await busca.getByRole("searchbox").fill(enlace);
  await busca.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Remover filtro Busca: " + enlace }),
  ).toBeVisible();
});

test("CGNAT gera quatro formatos e libera apenas o PDF selecionado ao cliente", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const nome = "Borda " + suffix;
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.getByRole("link", { name: "CGNAT", exact: true }).click();
  await page.getByRole("link", { name: "Novo plano" }).click();
  await page.getByLabel("Cliente", { exact: true }).selectOption(clients[0]);
  await page.getByLabel("Nome do plano").fill(nome);
  await page.getByLabel("Rede privada (RFC 6598)").fill("100.64.0.3/29");
  await page.getByLabel("Rede pública (IPv4)").fill("198.51.100.10/32");
  await page.getByLabel("Portas por assinante", { exact: true }).fill("1024");
  await page.getByLabel("Interface de saída").fill("sfp1");
  await page.getByRole("button", { name: "Salvar plano" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  const enderecoPlano = page.url();
  await expect(page.getByText("100.64.0.0/29", { exact: true })).toBeVisible();
  await page.getByLabel("Plataforma").selectOption("todos");
  await expect(
    page.getByLabel("Liberar PDF no portal do cliente"),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "Gerar arquivos" }).click();
  await expect(page.getByRole("status")).toHaveText("4 configurações geradas.");

  let relatorio = "";
  let scriptMikrotik = "";
  let conteudoMikrotik = "";
  for (const [plataforma, trecho, extensao] of [
    ["MikroTik RouterOS 6", "to-ports=1024-2047", "rsc"],
    ["MikroTik RouterOS 7", "to-ports=1024-2047", "rsc"],
    ["Linux iptables", "--to-source 198.51.100.10:1024-2047", "sh"],
    ["Linux nftables", "snat to 198.51.100.10:1024-2047", "sh"],
  ]) {
    const linha = page.getByRole("row").filter({
      has: page.getByRole("cell", { name: plataforma, exact: true }),
    });
    const hrefScript = await linha
      .getByRole("link", { name: "Baixar script" })
      .getAttribute("href");
    if (!hrefScript) throw new Error("Script não encontrado.");
    const script = await page.request.get(hrefScript);
    expect(script.status()).toBe(200);
    expect(script.headers()["content-disposition"]).toContain("." + extensao);
    const texto = await script.text();
    expect(texto).toContain("100.64.0.1");
    expect(texto).toContain(trecho);
    if (plataforma === "MikroTik RouterOS 7") {
      scriptMikrotik = hrefScript;
      conteudoMikrotik = texto;
      relatorio =
        (await linha
          .getByRole("link", { name: "Baixar PDF" })
          .getAttribute("href")) ?? "";
      await linha.getByRole("button", { name: "Liberar PDF" }).click();
      await expect(
        linha.getByRole("button", { name: "Revogar PDF" }),
      ).toBeVisible();
    }
  }
  if (!relatorio) throw new Error("Relatório não encontrado.");
  await page.getByRole("link", { name: "Editar plano" }).click();
  await page.getByLabel("Portas por assinante", { exact: true }).fill("2048");
  await page.getByRole("button", { name: "Salvar plano" }).click();
  await expect(page).toHaveURL(enderecoPlano);
  expect(await (await page.request.get(scriptMikrotik)).text()).toBe(
    conteudoMikrotik,
  );

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, customerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.getByRole("link", { name: "CGNAT", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Relatórios CGNAT" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Baixar PDF" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Baixar script" })).toHaveCount(
    0,
  );
  const pdf = await page.request.get(relatorio);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await PDFDocument.load(await pdf.body())).getPageCount()).toBe(1);
  expect((await page.request.get(scriptMikrotik)).status()).toBe(403);

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, otherCustomerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.getByRole("link", { name: "CGNAT", exact: true }).click();
  await expect(
    page.getByText("Nenhum relatório CGNAT disponível."),
  ).toBeVisible();
  expect((await page.request.get(relatorio)).status()).toBe(404);

  const equipe = await equipeApi();
  const idGeracao = relatorio.split("/").at(-2)!;
  const { error } = await equipe
    .from("cgnat_geracoes")
    .update({ disponivel_cliente: false })
    .eq("id", idGeracao);
  if (error) throw error;
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, customerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  expect((await page.request.get(relatorio)).status()).toBe(404);
});

test("CGNAT usa a mesma revisão ao gerar durante uma edição concorrente", async () => {
  const [primeira, segunda] = await Promise.all([equipeApi(), equipeApi()]);
  const plano = await primeira
    .from("cgnat_planos")
    .insert({
      cliente_id: clients[0],
      nome: "Revisão inicial " + suffix,
      rede_privada: "100.64.1.0/29",
      rede_publica: "198.51.100.11/32",
      portas_por_assinante: 1024,
    })
    .select("id")
    .single();
  if (plano.error) throw plano.error;
  const [geradas, edicao] = await Promise.all([
    primeira.rpc("cgnat_gerar", {
      p_plano: plano.data.id,
      p_destinos: ["iptables", "nftables"],
    }),
    segunda
      .from("cgnat_planos")
      .update({ nome: "Revisão editada " + suffix, portas_por_assinante: 2048 })
      .eq("id", plano.data.id),
  ]);
  if (geradas.error) throw geradas.error;
  if (edicao.error) throw edicao.error;
  const { data, error } = await primeira
    .from("cgnat_geracoes")
    .select("plano_nome,dados,mapeamentos")
    .in("id", geradas.data);
  if (error) throw error;
  expect(data).toHaveLength(2);
  expect(data[0]).toEqual(data[1]);
  const portas = data[0].plano_nome.startsWith("Revisão inicial") ? 1024 : 2048;
  expect(data[0].dados.portas_por_assinante).toBe(portas);
  expect(data[0].mapeamentos[0].porta_final).toBe(1024 + portas - 1);
});

test("Pix simulado confirma lançamento e reenvio do webhook com isolamento", async ({
  page,
  request,
}) => {
  test.setTimeout(100_000);
  const equipe = await equipeApi();
  const habilitado = await equipe.rpc("pix_simulado_habilitado");
  if (habilitado.error) throw habilitado.error;
  test.skip(!habilitado.data, "Pix simulado desativado no Supabase local.");
  const token = process.env.SUPABASE_TEST_PIX_TOKEN;
  if (!token) throw new Error("Token temporário do webhook indisponível.");
  const resultado = await admin
    .from("pagamentos")
    .insert(
      ["Pix manual", "Pix webhook", "Pix consulta"].map((referencia) => ({
        referencia,
        cliente_id: clients[0],
        valor: "150.00",
        data_vencimento: "2026-12-12",
      })),
    )
    .select("id,referencia");
  if (resultado.error) throw resultado.error;
  const pagamento = (referencia: string) =>
    resultado.data.find((item) => item.referencia === referencia)!.id;
  const base = "/financeiro/" + clients[0];

  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(base);
  const linha = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: "Pix manual", exact: true }),
  });
  await linha.getByRole("link", { name: "Gerar Pix simulado" }).click();
  await page
    .getByLabel("Descrição da cobrança")
    .fill("Pagamento de teste " + suffix);
  await page.getByRole("button", { name: "Gerar cobrança simulada" }).click();
  await expect(
    page.getByRole("heading", { name: "Cobrança Pix simulada" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Código simulado" }),
  ).toHaveValue(/^PIX-SIMULADO.*NAO-PAGAVEL$/);
  await page
    .getByRole("button", { name: "Simular confirmação de pagamento" })
    .click();
  await expect(
    page.getByText("Pagamento simulado confirmado.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Eventos da cobrança" }),
  ).toBeVisible();
  await page.goto(base);
  await expect(
    linha.getByRole("cell", { name: "Pago", exact: true }),
  ).toBeVisible();

  const args = (referencia: string) => ({
    p_pagamento: pagamento(referencia),
    p_cliente: clients[0],
    p_descricao: referencia,
  });
  const [primeira, segunda] = await Promise.all([
    equipe.rpc("pix_criar_cobranca", args("Pix webhook")),
    equipe.rpc("pix_criar_cobranca", args("Pix webhook")),
  ]);
  if (primeira.error) throw primeira.error;
  if (segunda.error) throw segunda.error;
  expect(primeira.data).toBe(segunda.data);
  const cobranca = await equipe
    .from("pix_cobrancas")
    .select("txid")
    .eq("id", primeira.data)
    .single();
  if (cobranca.error) throw cobranca.error;
  const pendente = await equipe.rpc("pix_criar_cobranca", args("Pix consulta"));
  if (pendente.error) throw pendente.error;

  const evento = {
    event_id: "pix-" + suffix,
    event_type: "pix.paid",
    txid: cobranca.data.txid,
    amount: "150.00",
    paid_at: "2026-12-09T01:00:00Z",
  };
  const endpoint = "/api/pix/webhooks/simulador";
  expect((await request.post(endpoint, { data: evento })).status()).toBe(401);
  expect(
    (
      await request.post(endpoint, {
        data: evento,
        headers: { "X-Simulator-Token": "incorreto" },
      })
    ).status(),
  ).toBe(401);
  const headers = { "X-Simulator-Token": token };
  expect(
    (
      await request.post(endpoint, {
        data: { ...evento, event_type: "outro" },
        headers,
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post(endpoint, {
        data: { ...evento, amount: "149.99" },
        headers,
      })
    ).status(),
  ).toBe(400);
  const reenvios = await Promise.all([
    request.post(endpoint, { data: evento, headers }),
    request.post(endpoint, { data: evento, headers }),
  ]);
  for (const resposta of reenvios) expect(resposta.status()).toBe(200);
  const respostas = await Promise.all(
    reenvios.map((resposta) => resposta.json()),
  );
  expect(respostas.map((resposta) => resposta.new).sort()).toEqual([
    false,
    true,
  ]);
  const { data: eventos, error: erroEventos } = await equipe
    .from("pix_eventos")
    .select("evento_id")
    .eq("cobranca_id", primeira.data);
  if (erroEventos) throw erroEventos;
  expect(eventos).toEqual([{ evento_id: evento.event_id }]);
  const { data: baixa, error: erroBaixa } = await equipe
    .from("pagamentos")
    .select("status,data_pagamento")
    .eq("id", pagamento("Pix webhook"))
    .single();
  if (erroBaixa) throw erroBaixa;
  expect(baixa).toEqual({ status: "P", data_pagamento: "2026-12-08" });

  const detalhe = base + "/pix/" + pendente.data;
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, customerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(detalhe);
  await expect(
    page.getByRole("img", { name: /QR Code simulado/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Simular confirmação de pagamento" }),
  ).toHaveCount(0);
  const qr = await page.request.get(detalhe + "/qr");
  expect(qr.status()).toBe(200);
  expect(qr.headers()["content-type"]).toBe("image/svg+xml");
  expect(await qr.text()).toContain("<svg");

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await login(page, otherCustomerEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  expect((await page.request.get(detalhe)).status()).toBe(404);
  expect((await page.request.get(detalhe + "/qr")).status()).toBe(404);
});

test("equipe registra pagamento, gera minuta e entrega PDF privado ao cliente certo", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const base = "/financeiro/" + clients[0];
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto(base);
  await page
    .getByRole("link", { name: "Editar perfil e dados contratuais" })
    .click();
  await page.getByLabel("Mensalidade (R$)").fill("1.234,56");
  await page.getByLabel("Dia de vencimento").fill("31");
  await page.getByLabel("Forma de pagamento").selectOption("BOL");
  await page.getByLabel("Observações internas").fill("Nota interna de teste");
  await page.getByRole("button", { name: "Salvar perfil financeiro" }).click();
  await expect(page.getByText(/1\.234,56/)).toBeVisible();
  await page
    .getByRole("link", { name: "Editar perfil e dados contratuais" })
    .click();
  await page.getByLabel("Endereço da sede").fill("Endereço de teste 100");
  await page.getByLabel("CPF", { exact: true }).fill("CPF de teste");
  await page.getByRole("button", { name: "Salvar dados contratuais" }).click();
  await expect(page).toHaveURL(new RegExp(base + "$"));

  await page.getByRole("link", { name: "+ Novo lançamento" }).click();
  await page.getByLabel("Referência").fill("Março/2028");
  await page.getByLabel("Valor (R$)").fill("1.234,56");
  await page.getByLabel("Data de vencimento").fill("2028-03-31");
  await page.getByLabel("Estado", { exact: true }).selectOption("P");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByText(/Informe a data de pagamento/)).toBeVisible();
  await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("P");
  await page.getByLabel("Data do pagamento").fill("2028-03-29");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByRole("cell", { name: "29/03/2028" })).toBeVisible();

  await page
    .getByRole("link", { name: "Modelos de contrato", exact: true })
    .click();
  await page.getByLabel("Nome do modelo").fill(nomeModeloFinanceiro);
  await page
    .getByLabel("Texto do modelo")
    .fill(
      "<p>Contratante <strong>{{ cliente.nome_fantasia }}</strong></p>" +
        "<p>CPF {{ cliente.cpf }}</p><p>Mensalidade R$ {{ financeiro.valor_mensalidade }}</p>" +
        "<p>Vigência até {{ contrato.data_vencimento }}</p>",
    );
  await page.getByRole("button", { name: "Salvar modelo" }).click();
  await expect(
    page.getByRole("cell", { name: nomeModeloFinanceiro }),
  ).toBeVisible();
  await page.goto(base);
  await page.getByRole("link", { name: "+ Novo contrato" }).click();
  await page
    .getByLabel("Modelo de contrato")
    .selectOption({ label: nomeModeloFinanceiro });
  await page.getByLabel("Data de início").fill("2028-02-29");
  await page.getByRole("button", { name: "Salvar contrato" }).click();
  await expect(
    page.getByText("Contrato salvo.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Data de vencimento")).toHaveValue("2029-02-28");
  const editor = page.url();
  await page.getByRole("link", { name: "Visualizar minuta" }).click();
  const documento = page.getByRole("article", { name: "Texto da minuta" });
  await expect(documento.getByText("Vigência até 28/02/2029")).toBeVisible();
  await expect(documento.getByText(companyA, { exact: true })).toBeVisible();
  await expect(
    documento.getByText("CPF CPF de teste", { exact: true }),
  ).toBeVisible();
  await expect(
    documento.getByText("Mensalidade R$ 1234,56", { exact: true }),
  ).toBeVisible();
  const minuta = page.url();
  const folha = await page.pdf({ preferCSSPageSize: true });
  expect(folha.subarray(0, 5).toString()).toBe("%PDF-");
  const inicioRodape = folha.lastIndexOf("startxref");
  expect(inicioRodape).toBeGreaterThan(0);
  // Insere comentários após a tabela de referências para testar o limite sem mudar seus offsets.
  const espaco = Buffer.alloc(limitePdf - folha.length, " ");
  for (let i = 0; i < espaco.length; i += 128) {
    espaco[i] = 0x25;
    espaco[Math.min(i + 127, espaco.length - 1)] = 0x0a;
  }
  const pdf = Buffer.concat([
    folha.subarray(0, inicioRodape),
    espaco,
    folha.subarray(inicioRodape),
  ]);

  const cliente = await browser.newPage();
  await login(cliente, customerEmail);
  await expect(cliente).toHaveURL(/\/clientes$/);
  await cliente.goto(base);
  await expect(cliente.getByRole("cell", { name: "Março/2028" })).toBeVisible();
  await expect(cliente.getByText("Nota interna de teste")).toHaveCount(0);
  await cliente.getByRole("link", { name: "Ler minuta" }).click();
  await expect(
    cliente.getByRole("article").getByText("CPF CPF de teste", { exact: true }),
  ).toBeVisible();

  await page.goto(editor);
  const arquivo = page.getByLabel("PDF assinado (até 10 MB)");
  await arquivo.setInputFiles({
    name: "falso.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html>arquivo inválido</html>"),
  });
  await page.getByRole("button", { name: "Anexar PDF" }).click();
  await expect(page.getByText(/assinatura PDF válida/)).toBeVisible();
  const caminhoPdf = testInfo.outputPath("assinatura-contrato.pdf");
  await mkdir(dirname(caminhoPdf), { recursive: true });
  await writeFile(caminhoPdf, pdf);
  await arquivo.setInputFiles(caminhoPdf);
  await page.getByRole("button", { name: "Anexar PDF" }).click();
  await expect(
    page.getByText("PDF assinado anexado.", { exact: true }),
  ).toBeVisible({ timeout: 30_000 });

  await cliente.goto(base);
  const link = cliente.getByRole("link", { name: "Baixar PDF assinado" });
  await expect(link).toBeVisible();
  const href = await link.getAttribute("href");
  if (!href) throw new Error("O PDF deve ter uma rota de download.");
  const pdfUrl = new URL(href, cliente.url()).href;
  const download = await cliente.request.get(pdfUrl);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toBe("application/pdf");
  expect(download.headers()["content-disposition"]).toContain(
    "assinatura-contrato.pdf",
  );
  expect((await download.body()).equals(pdf)).toBe(true);
  await expect(cliente.getByRole("link", { name: "Ler minuta" })).toHaveCount(
    0,
  );
  await cliente.goto(minuta);
  await expect(cliente.getByRole("heading", { name: "404" })).toBeVisible();

  const outro = await browser.newPage();
  await login(outro, otherCustomerEmail);
  await expect(outro).toHaveURL(/\/clientes$/);
  expect((await outro.request.get(pdfUrl)).status()).toBe(404);
  const registro = await admin
    .from("contratos")
    .select("arquivo_pdf")
    .eq("cliente_id", clients[0])
    .single();
  if (registro.error) throw registro.error;
  const apiOutro = await equipeApi(otherCustomerEmail);
  const acessoDireto = await apiOutro.storage
    .from(bucketContratos)
    .download(registro.data.arquivo_pdf);
  expect(acessoDireto.error).toBeTruthy();
  await outro.close();
  await cliente.close();
});

test("admin vincula e desativa o acesso, inclusive em uma sessão aberta", async ({
  page,
  browser,
  request,
}) => {
  const health = await request.get("/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({
    status: "ok",
    database: "ok",
    auth: "ok",
  });
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/usuarios");
  await page
    .getByRole("searchbox", { name: "Buscar por nome ou e-mail" })
    .fill(operatorEmail);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  const conta = page.getByRole("row").filter({ hasText: operatorEmail });
  await conta.getByRole("link", { name: "Vincular perfil" }).click();
  await page
    .getByLabel("Nome", { exact: true })
    .fill("Operador de homologação");
  await page.getByLabel("Papel", { exact: true }).selectOption("operador");
  await page.getByRole("button", { name: "Salvar acesso" }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
  const contexto = await browser.newContext();
  try {
    const operador = await contexto.newPage();
    await login(operador, operatorEmail);
    await expect(operador).toHaveURL(/\/clientes$/);
    await operador.goto("/usuarios");
    await expect(operador).toHaveURL(/\/clientes$/);
    const api = await equipeApi(operatorEmail);
    expect((await api.rpc("erp_usuarios")).error?.code).toBe("42501");
    await page.goto("/usuarios?" + new URLSearchParams({ q: operatorEmail }));
    await conta.getByRole("link", { name: "Editar acesso" }).click();
    await page.getByLabel("Acesso ativo").uncheck();
    await page.getByRole("button", { name: "Salvar acesso" }).click();
    await expect(page).toHaveURL(/\/usuarios$/);
    await operador.reload();
    await expect(
      operador.getByRole("heading", { name: "Acesso desativado" }),
    ).toBeVisible();
    const { data, error } = await api.from("clientes").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  } finally {
    await contexto.close();
  }
});

async function linkDoEmail(
  mailpit: URL,
  email: string,
  tipo: "invite" | "recovery",
) {
  let id: string | undefined;
  await expect
    .poll(async () => {
      const resposta = await fetch(new URL("/api/v1/messages", mailpit));
      if (!resposta.ok) throw new Error("Mailpit de testes indisponível.");
      const { messages } = (await resposta.json()) as {
        messages: { ID: string; To: { Address: string }[]; Subject: string }[];
      };
      id = messages.find(
        (mensagem) =>
          mensagem.To.some(({ Address }) => Address === email) &&
          mensagem.Subject ===
            (tipo === "invite"
              ? "Convite para acessar o ERP"
              : "Recuperação de senha do ERP"),
      )?.ID;
      return Boolean(id);
    })
    .toBe(true);
  const resposta = await fetch(new URL("/api/v1/message/" + id, mailpit));
  if (!resposta.ok) throw new Error("Mensagem de teste indisponível.");
  const campos = (await resposta.json()) as { HTML: string };
  const link = campos.HTML.match(/href="([^"]+#token_hash=[^"]+)"/)?.[1];
  if (!link) throw new Error("A mensagem de teste não contém o link esperado.");
  return link.replaceAll("&amp;", "&");
}

async function definirSenha(page: Page, senha: string, confirmacao = senha) {
  await page.locator('input[name="senha"]').fill(senha);
  await page.locator('input[name="confirmacao"]').fill(confirmacao);
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
}

test("convite e recuperação por e-mail, com link de uso único", async ({
  page,
  browser,
  baseURL,
}) => {
  const mailbox = process.env.ERP_TEST_MAILPIT_URL;
  test.skip(
    !mailbox,
    "Defina ERP_TEST_MAILPIT_URL para o Mailpit do stack local.",
  );
  const mailpit = new URL(mailbox!);
  if (!["127.0.0.1", "localhost"].includes(mailpit.hostname))
    throw new Error("O Mailpit de teste precisa ser local.");
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/usuarios/novo");
  await page.getByLabel("E-mail").fill(invitedEmail);
  await page.getByLabel("Nome", { exact: true }).fill("Cliente convidado");
  await page.getByLabel("Empresa", { exact: true }).selectOption(clients[0]);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page).toHaveURL(/\/usuarios$/);
  const { data: convidado, error } = await admin
    .from("perfis")
    .select("id")
    .eq("nome", "Cliente convidado")
    .eq("cliente_id", clients[0])
    .single();
  if (error) throw error;
  users.push(convidado.id);
  const convite = await linkDoEmail(mailpit, invitedEmail, "invite");
  expect(new URL(convite).origin).toBe(baseURL);
  const contexto = await browser.newContext();
  try {
    const cliente = await contexto.newPage();
    await cliente.goto(convite);
    const inicial = randomBytes(24).toString("base64url");
    await definirSenha(cliente, inicial, password);
    await expect(cliente.locator("main").getByRole("alert")).toHaveText(
      "As senhas precisam ser iguais.",
    );
    await definirSenha(cliente, inicial);
    await expect(cliente).toHaveURL(/\/login\?senha=atualizada$/);
    await login(cliente, invitedEmail, inicial);
    await expect(cliente).toHaveURL(/\/clientes$/);
    await cliente.getByRole("button", { name: /Sair/ }).click();
    await expect(cliente).toHaveURL(/\/login$/);
    await cliente.getByRole("link", { name: /Esqueci minha senha/ }).click();
    await expect(cliente).toHaveURL(/\/login\/recuperar$/);
    await cliente.waitForLoadState("networkidle");
    await cliente.getByLabel("E-mail").fill(invitedEmail);
    await cliente.getByRole("button", { name: "Enviar instruções" }).click();
    await expect(cliente.getByRole("status")).toHaveText(
      /Se o e-mail estiver cadastrado/,
    );
    const recuperacao = await linkDoEmail(mailpit, invitedEmail, "recovery");
    expect(new URL(recuperacao).origin).toBe(baseURL);
    const nova = randomBytes(24).toString("base64url");
    await cliente.goto(recuperacao);
    await definirSenha(cliente, nova);
    await expect(cliente).toHaveURL(/\/login\?senha=atualizada$/);
    await cliente.goto(recuperacao);
    await definirSenha(cliente, inicial);
    await expect(cliente.locator("main").getByRole("alert")).toHaveText(
      /já foi usado/,
    );
    await login(cliente, invitedEmail, nova);
    await expect(cliente).toHaveURL(/\/clientes$/);
  } finally {
    await contexto.close();
  }
});

test("gera mensalidade, concilia estados e prepara lembrete autorizado", async ({
  page,
}) => {
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/financeiro/" + clients[0] + "/perfil");
  await page.getByLabel("Mensalidade (R$)").fill("125,50");
  await page.getByLabel("Dia de vencimento").fill("31");
  await page.getByLabel("Forma de pagamento").selectOption("PIX");
  await page.getByLabel("Primeira competência automática").fill("2032-02");
  await page
    .getByLabel("WhatsApp autorizado para cobranças")
    .fill("+55 (85) 99999-9999");
  await page
    .getByLabel("Telegram autorizado para cobranças")
    .fill("+55 (85) 98888-1111");
  await page.getByRole("button", { name: "Salvar perfil financeiro" }).click();
  await expect(page).toHaveURL("/financeiro/" + clients[0]);
  await page.getByRole("link", { name: "Cobranças mensais" }).click();
  await page.locator('input[type="month"][name="mes"]').fill("2032-02");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/mes=2032-02/);
  await page.getByRole("button", { name: "Gerar mensalidades" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "1 mensalidade(s) gerada(s).",
  );
  const linha = page.getByRole("row").filter({ hasText: "02/2032" });
  await expect(linha.getByRole("cell", { name: "29/02/2032" })).toBeVisible();
  await expect(linha.getByRole("cell", { name: "A vencer" })).toBeVisible();
  const resumo = page.getByRole("region", { name: "Lembretes de pagamento" });
  await expect(resumo).toBeVisible();
  if (await resumo.getByText("Chave Pix pendente").count()) {
    await expect(
      linha.getByRole("link", { name: "Chave Pix pendente" }),
    ).toBeVisible();
    await expect(linha.getByText("Revisar lembrete")).toHaveCount(0);
    await resumo.getByText("Cadastrar chave Pix").click();
    await resumo.getByLabel("Chave Pix de recebimento").fill("12345678901");
    await resumo.getByLabel("Confirme a chave Pix").fill("12345678901");
    await resumo.getByRole("button", { name: "Salvar chave Pix" }).click();
    await expect(resumo.getByRole("alert")).toContainText("chave aleatória");
  } else {
    await linha.getByText("Revisar lembrete").click();
    const lembrete = new URL(
      (await linha
        .getByRole("link", { name: "Abrir WhatsApp" })
        .getAttribute("href"))!,
    );
    const telegram = new URL(
      (await linha
        .getByRole("link", { name: "Abrir Telegram" })
        .getAttribute("href"))!,
    );
    expect(lembrete.host).toBe("wa.me");
    expect(lembrete.pathname).toBe("/5585999999999");
    expect(telegram.host).toBe("t.me");
    expect(telegram.pathname).toBe("/+5585988881111");
    const mensagem = lembrete.searchParams.get("text");
    expect(mensagem).toContain("02/2032");
    expect(mensagem).toMatch(/R\$\s125,50/);
    expect(mensagem).toContain("Chave Pix");
    expect(telegram.searchParams.get("text")).toBe(mensagem);
  }
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(resumo).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Gerar mensalidades" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Nenhuma mensalidade nova para esta seleção.",
  );

  const [equipe, equipe2, cliente] = await Promise.all([
    equipeApi(),
    equipeApi(),
    equipeApi(customerEmail),
  ]);
  const args = { p_mes: "2032-03-01", p_cliente: clients[0] };
  const geracoes = await Promise.all([
    equipe.rpc("financeiro_gerar_recorrencias", args),
    equipe2.rpc("financeiro_gerar_recorrencias", args),
  ]);
  expect(geracoes.map((resultado) => resultado.error)).toEqual([null, null]);
  expect(geracoes.map((resultado) => resultado.data).sort()).toEqual([0, 1]);
  expect((await cliente.from("financeiro_carteira").select("id")).data).toEqual(
    [],
  );
  const baixa = await equipe
    .from("pagamentos")
    .update({ status: "P", data_pagamento: "2032-02-29" })
    .eq("cliente_id", clients[0])
    .eq("referencia", "02/2032");
  expect(baixa.error).toBeNull();
  await page.reload();
  await expect(linha.getByRole("cell", { name: "Pago" })).toBeVisible();
  await expect(linha.getByText("Revisar lembrete")).toHaveCount(0);
  await expect(linha.getByRole("link", { name: "Abrir WhatsApp" })).toHaveCount(
    0,
  );
});

test("painel financeiro registra despesas e acompanha lembretes manuais", async ({
  page,
}) => {
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Recife",
  }).format(new Date());
  const perfil = await admin.from("financeiro_clientes").upsert({
    cliente_id: clients[1],
    valor_mensalidade: "125.50",
    dia_vencimento: 10,
    forma_pagamento: "TRA",
    whatsapp_cobranca: "+5585988881111",
  });
  if (perfil.error) throw perfil.error;
  const lancamento = await admin.from("pagamentos").insert({
    cliente_id: clients[1],
    referencia: "Consultoria teste",
    valor: "125.50",
    data_vencimento: hoje,
  });
  if (lancamento.error) throw lancamento.error;
  await login(page, teamEmail);
  await expect(page).toHaveURL(/\/clientes$/);
  await page.goto("/financeiro/painel?cliente=" + clients[1]);
  const carteira = page.getByRole("region", {
    name: "Cobranças da competência",
  });
  await expect(carteira.getByText(/R\$\s125,50/)).toHaveCount(2);
  const caixa = page.getByRole("region", { name: "Caixa do mês" });
  await page.getByText("Registrar despesa").click();
  await page.getByLabel("Descrição", { exact: true }).fill("Despesa de teste");
  await page.getByLabel("Valor da despesa (R$)").fill("25,50");
  await page.getByRole("button", { name: "Salvar despesa" }).click();
  await expect(page.getByRole("status")).toHaveText("Despesa registrada.");
  await expect(caixa.getByText(/^R\$\s25,50$/)).toBeVisible();
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancelar despesa" }).click();
  await expect(page.getByRole("cell", { name: "Cancelada" })).toBeVisible();
  await expect(caixa.getByText(/^R\$\s25,50$/)).toHaveCount(0);
  await page.getByRole("link", { name: "Cobranças mensais" }).click();
  const linha = page.getByRole("row").filter({ hasText: "Consultoria teste" });
  await linha.getByText("Revisar lembrete").click();
  await linha.getByRole("button", { name: "Registrar envio manual" }).click();
  await expect(linha.getByRole("status")).toContainText(
    "Envio manual informado",
  );
  await linha.getByRole("link", { name: "Histórico de lembretes" }).click();
  await expect(
    page.getByRole("cell", { name: "Consultoria teste" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Envio manual informado" }),
  ).toBeVisible();
  const manifest = await page.request.get("/manifest.webmanifest");
  expect(await manifest.json()).toMatchObject({
    display: "standalone",
    start_url: "/",
  });
  for (const tamanho of [192, 512]) {
    const icone = await page.request.get("/icone/" + tamanho);
    expect(icone.status()).toBe(200);
    expect(icone.headers()["content-type"]).toContain("image/png");
    const png = await icone.body();
    expect(png.readUInt32BE(16)).toBe(tamanho);
    expect(png.readUInt32BE(20)).toBe(tamanho);
  }
});
