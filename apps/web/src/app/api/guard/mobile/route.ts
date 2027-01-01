import { createHash, randomBytes } from "node:crypto";
import { db, eq, guardMobile } from "@paramlab/db";
import { auth } from "~/auth/server";

async function change(request: Request, revoke: boolean) {
  const origin = new URL(request.url);
  if (
    origin.origin !== request.headers.get("origin") ||
    origin.protocol !== "https:"
  )
    return new Response(null, { status: 403 });
  const session = await auth.api.getSession({ headers: request.headers });
  const userId = session?.user.id;
  if (!userId || request.headers.get("X-Guard-Account") !== userId)
    return new Response(null, { status: 401 });
  if (revoke) {
    await db.delete(guardMobile).where(eq(guardMobile.userId, userId));
    return new Response(null, { status: 204 });
  }
  const token = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(token).digest("hex");
  const expires = new Date(Date.now() + 30 * 86400000);
  await db
    .insert(guardMobile)
    .values({ userId, digest, expires })
    .onConflictDoUpdate({
      target: guardMobile.userId,
      set: { digest, expires },
    });
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
export function POST(request: Request) {
  return change(request, false);
}
export function DELETE(request: Request) {
  return change(request, true);
}
