import "server-only";
import { type Body, readBody } from "./inputs";
import { once } from "./once";
import type { Admin } from "./session";
import { verifyToken } from "./verify-token";

type WithId = { params: Promise<{ id: string }> };

// Admin-only API routes that make one change and answer { ok: true }.
// Adding can also answer with the new ID.

export const adminAdd = (
  add: (body: Body, admin: Admin) => Promise<{ id: string } | void>,
) =>
  verifyToken(async (request, _context, admin) => {
    const body = await readBody(request);
    return once(request, admin.id, async () => ({
      ok: true,
      ...(await add(body, admin)),
    }));
  });

export const adminUpdate = (
  update: (id: string, body: Body, admin: Admin) => Promise<void>,
) =>
  verifyToken(async (request, context: WithId, admin) => {
    const { id } = await context.params;
    await update(id, await readBody(request), admin);
    return Response.json({ ok: true });
  });

export const adminDelete = (
  remove: (id: string, admin: Admin) => Promise<void>,
) =>
  verifyToken(async (_request, context: WithId, admin) => {
    await remove((await context.params).id, admin);
    return Response.json({ ok: true });
  });
