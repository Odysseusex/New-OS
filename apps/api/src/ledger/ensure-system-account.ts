import { Prisma } from "@prisma/client";
import { SYSTEM_ACCOUNT_DEFS, SystemAccountKey } from "@bakery-os/shared";

// An organization whose chart of accounts already exists gets a system account added later (the
// participants' personal accounts, gift certificates) at its first use, so the first operation is
// journalised like any other. One that has not created its system accounts yet gets it with the rest.
export async function ensureSystemLedgerAccount(tx: Prisma.TransactionClient, organizationId: string, key: SystemAccountKey): Promise<void> {
  const existing = await tx.ledgerAccount.findMany({ where: { organizationId }, select: { code: true, systemAccountKey: true } });
  if (!existing.some((a) => a.systemAccountKey) || existing.some((a) => a.systemAccountKey === key)) return;
  const codes = new Set(existing.map((a) => a.code));
  let code: string = key;
  for (let n = 2; codes.has(code); n += 1) code = `${key}_${n}`;
  const def = SYSTEM_ACCOUNT_DEFS[key];
  await tx.ledgerAccount.create({ data: { organizationId, code, name: def.name, type: def.type, normalBalance: def.normalBalance, systemAccountKey: key } });
}
