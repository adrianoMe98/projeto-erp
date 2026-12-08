import Link from "next/link";
import { AlternarTema } from "@/app/tema";
import { RedefinirSenhaForm } from "../recuperar/forms";

export const dynamic = "force-dynamic";

export default function RedefinirSenha() {
  return (
    <main className="center-card">
      <AlternarTema />
      <h1>Definir senha</h1>
      <RedefinirSenhaForm />
      <Link className="field-link" href="/login">
        Voltar ao login
      </Link>
    </main>
  );
}
