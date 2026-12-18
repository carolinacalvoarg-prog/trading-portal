import Link from "next/link";
import { Badge } from "@/components/fields";
import {
  STAGE_LABEL,
  STATUS_LABEL,
  formatUsd,
  type Account,
  type AccountStatus,
} from "@/lib/propfirms";
import type { DaysProgress } from "@/lib/payout-progress";

const STATUS_TONE: Record<AccountStatus, "emerald" | "sky" | "red" | "zinc"> = {
  active: "emerald",
  passed: "sky",
  failed: "red",
  closed: "zinc",
};

/** Una fila de la tabla: la cuenta con todo lo calculado para mostrarla. */
export type AccountRow = Account & {
  firmName: string;
  planName: string;
  balance: number;
  /** Resultado del trading (antes de retiros). */
  pnl: number;
  withdrawn: number;
  /** Solo fondeadas con regla de días mínimos. */
  payoutDays: DaysProgress | null;
};

type Column = {
  label: string;
  align?: "right";
  /** Se oculta en pantallas chicas. */
  wide?: boolean;
  cell: (a: AccountRow) => React.ReactNode;
};

const pct = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

function Money({ value, signed = false }: { value: number; signed?: boolean }) {
  const tone = !signed || value === 0 ? "" : value > 0 ? "text-emerald-400" : "text-red-400";
  return (
    <span className={`tabular-nums ${tone}`}>
      {signed && value > 0 ? "+" : ""}
      {formatUsd(value)}
    </span>
  );
}

function PayoutDays({ p, wide = false }: { p: DaysProgress | null; wide?: boolean }) {
  if (!p) return <span className="text-zinc-600">—</span>;
  const daysOk = p.done >= p.required;
  const shown = Math.min(p.done, p.required);
  return (
    <div className={`flex flex-col gap-1 ${wide ? "w-full" : "w-32"}`}>
      {p.required > 0 && (
        <>
          <span
            className={`tabular-nums ${daysOk ? "text-emerald-400" : ""}`}
            title={`Cuenta ${p.criterion}${p.since ? ` desde el retiro del ${p.since}` : ""}.`}
          >
            {shown}/{p.required} días{daysOk && " ✓"}
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <span
              className={`block h-full rounded-full ${daysOk ? "bg-emerald-500" : "bg-sky-500"}`}
              style={{ width: `${(shown / p.required) * 100}%` }}
            />
          </span>
        </>
      )}
      {p.bufferLeft != null && (
        <span className={`text-xs ${p.bufferLeft === 0 ? "text-emerald-400" : "text-amber-400"}`}>
          {p.bufferLeft === 0 ? "Colchón ✓" : `Colchón: faltan ${formatUsd(p.bufferLeft)}`}
        </span>
      )}
    </div>
  );
}

/**
 * Columnas de la tabla de cuentas. Para sumar una columna nueva (días para el retiro,
 * salud de la cuenta, etc.) se agrega una entrada acá y el dato en AccountRow.
 */
const COLUMNS: Column[] = [
  {
    label: "Cuenta",
    cell: (a) => (
      <div className="flex flex-col">
        <span className="font-medium">{a.nickname ?? a.account_number}</span>
        {a.nickname && <span className="font-mono text-xs text-zinc-500">{a.account_number}</span>}
      </div>
    ),
  },
  {
    label: "Plan",
    wide: true,
    cell: (a) => (
      <div className="flex flex-col">
        <span>{a.firmName}</span>
        <span className="text-xs text-zinc-500">{a.planName}</span>
      </div>
    ),
  },
  {
    label: "Etapa",
    cell: (a) => <Badge tone={a.stage === "funded" ? "amber" : "zinc"}>{STAGE_LABEL[a.stage]}</Badge>,
  },
  {
    label: "Estado",
    wide: true,
    cell: (a) => <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>,
  },
  {
    label: "Retiro",
    cell: (a) => <PayoutDays p={a.payoutDays} />,
  },
  {
    label: "Saldo",
    align: "right",
    cell: (a) => (
      <div className="flex flex-col items-end">
        <Money value={a.balance} />
        <span className="text-xs text-zinc-500">
          {a.withdrawn > 0 ? (
            <span className="text-violet-400">retirado {formatUsd(a.withdrawn)}</span>
          ) : (
            <>de {formatUsd(a.starting_balance)}</>
          )}
        </span>
      </div>
    ),
  },
  {
    label: "Resultado",
    align: "right",
    cell: (a) => (
      <div className="flex flex-col items-end">
        <Money value={a.pnl} signed />
        <span className="text-xs text-zinc-500">
          {a.starting_balance ? pct.format(a.pnl / a.starting_balance) : ""}
        </span>
      </div>
    ),
  },
];

/** Vista de celular: una ficha por cuenta con lo importante a la vista. */
function AccountCard({ a }: { a: AccountRow }) {
  return (
    <Link
      href={`/cuentas/${a.id}`}
      className="flex flex-col gap-3 rounded-xl border border-zinc-800 p-4 active:bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{a.nickname ?? a.account_number}</span>
          <span className="truncate text-xs text-zinc-500">
            {a.firmName} · {a.planName}
          </span>
        </div>
        <div className="flex shrink-0 gap-1">
          <Badge tone={a.stage === "funded" ? "amber" : "zinc"}>{STAGE_LABEL[a.stage]}</Badge>
          {a.status !== "active" && <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="flex flex-col">
          <span className="text-xs text-zinc-500">Saldo</span>
          <span className="text-lg font-semibold">
            <Money value={a.balance} />
          </span>
          {a.withdrawn > 0 && (
            <span className="text-xs text-violet-400">retirado {formatUsd(a.withdrawn)}</span>
          )}
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs text-zinc-500">Resultado</span>
          <span className="text-lg font-semibold">
            <Money value={a.pnl} signed />
          </span>
          <span className="text-xs text-zinc-500">
            {a.starting_balance ? pct.format(a.pnl / a.starting_balance) : ""}
          </span>
        </div>
      </div>
      {a.payoutDays && (
        <div className="flex items-center gap-3 text-sm">
          <span className="shrink-0 text-xs text-zinc-500">Retiro</span>
          <PayoutDays p={a.payoutDays} wide />
        </div>
      )}
    </Link>
  );
}

export function AccountsTable({ rows }: { rows: AccountRow[] }) {
  const cellClass = (c: Column) =>
    `px-3 py-2 ${c.align === "right" ? "text-right" : "text-left"} ${c.wide ? "hidden lg:table-cell" : ""}`;
  return (
    <>
    <div className="flex flex-col gap-3 md:hidden">
      {rows.map((a) => (
        <AccountCard key={a.id} a={a} />
      ))}
    </div>
    <div className="hidden overflow-x-auto rounded-lg border border-zinc-800 md:block">
      <table className="w-full text-sm">
        <thead className="bg-zinc-900 text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.label} className={`${cellClass(c)} font-medium`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {rows.map((a) => (
            <tr key={a.id} className="relative hover:bg-zinc-900">
              {COLUMNS.map((c, i) => (
                <td key={c.label} className={cellClass(c)}>
                  {i === 0 ? (
                    // El link cubre toda la fila.
                    <Link href={`/cuentas/${a.id}`} className="after:absolute after:inset-0">
                      {c.cell(a)}
                    </Link>
                  ) : (
                    c.cell(a)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
