import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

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
const pendingEmail = `pending-${suffix}@example.test`;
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
    for (const tabela of [
      "historico_ipam",
      "enderecos_ip",
      "subredes",
      "vlans",
      "secoes_ipam",
      "vrfs",
      "chamados",
      "equipamentos",
    ]) {
      const resultado = await admin
        .from(tabela)
        .delete()
        .in("cliente_id", clients);
      if (resultado.error) throw resultado.error;
    }
    const { error } = await admin.from("clientes").delete().in("id", clients);
    if (error) throw error;
  }
});
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: /Entrar na plataforma/ }).click();
}

async function equipeApi() {
  const equipe = createClient(
    url,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const sessao = await equipe.auth.signInWithPassword({
    email: teamEmail,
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
  await page.getByLabel("Prefixo, IP ou nome").fill(hostname);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(
    page.getByRole("link", { name: /2001:db8::\/48/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /2001:db8::\/48/ }).click();
  await expect(page.getByRole("cell", { name: hostname })).toBeVisible();
  await expect(page.getByRole("link", { name: "+ Endereço IP" })).toHaveCount(
    0,
  );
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
