import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { getPage } from "./paging";
import { contains } from "./search";
import type { Admin } from "./session";

export type Tx = Prisma.TransactionClient;
export type Action = "Added" | "Changed" | "Cancelled" | "Deleted";

export type ActivityRow = {
  id: string;
  at: string;
  adminName: string;
  action: string;
  subject: string;
  detail: string;
};

/**
 * Notes who changed what. Pass the transaction that makes the change, so
 * neither can be saved without the other.
 */
export async function record(
  tx: Tx,
  admin: Admin,
  action: Action,
  subject: string,
  detail = "",
) {
  await tx.activity.create({
    data: { adminId: admin.id, adminName: admin.name, action, subject, detail },
  });
}

/** One page of what admins did, latest first. */
export async function listActivity(requestedPage: number, text = "") {
  const where: Prisma.ActivityWhereInput = text
    ? {
        OR: [
          { subject: contains(text) },
          { detail: contains(text) },
          { adminName: contains(text) },
        ],
      }
    : {};
  const count = await db.activity.count({ where });
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const found = await db.activity.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip,
    take,
  });
  const rows: ActivityRow[] = found.map(({ createdAt, ...entry }) => ({
    id: entry.id,
    at: createdAt.toISOString(),
    adminName: entry.adminName,
    action: entry.action,
    subject: entry.subject,
    detail: entry.detail,
  }));
  return { rows, count, page, pages };
}
