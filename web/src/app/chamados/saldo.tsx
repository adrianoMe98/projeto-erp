import { formatoHoras } from "@/lib/chamados";
import type { SaldoHoras } from "@/lib/database.types";

export function Saldo({ saldo }: { saldo: SaldoHoras }) {
  return (
    <section className="stat-card" aria-label="Franquia de horas">
      <span>Saldo de horas no mês</span>
      <strong>{formatoHoras(saldo.saldo)}</strong>
      <p>
        {formatoHoras(saldo.consumidas)} utilizadas de{" "}
        {formatoHoras(saldo.franquia)} contratadas
      </p>
    </section>
  );
}
