import Link from "next/link";
import { AlternarTema } from "@/app/tema";
import { RecuperarSenhaForm } from "./forms";

export default function RecuperarSenha() {
  return (
    <main className="center-card">
      <AlternarTema />
      <h1>Recuperar senha</h1>
      <p>Informe o e-mail cadastrado no ERP.</p>
      <RecuperarSenhaForm />
      <Link className="field-link" href="/login">
        Voltar ao login
      </Link>
    </main>
  );
}
