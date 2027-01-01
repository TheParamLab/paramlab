import { createHash } from "node:crypto";
import { and, db, desc, eq, gt, guardMobile, guardTrip } from "@paramlab/db";
import { auth } from "~/auth/server";
import { decode9 } from "../../../devices/guard-trip9";

const reject = (status: number) => new Response(null, { status });
const fresh = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
async function owner(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session || session.user.id !== req.headers.get("X-Guard-Account"))
    return null;
  return session.user.id;
}
export async function GET(req: Request) {
  const id = await owner(req);
  if (!id) return reject(401);
  const items = await db
    .select({ summary: guardTrip.summary })
    .from(guardTrip)
    .where(eq(guardTrip.userId, id))
    .orderBy(desc(guardTrip.created), desc(guardTrip.tripId))
    .limit(30);
  return fresh(items.map((item) => item.summary));
}
export async function POST(req: Request) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(
    req.headers.get("authorization") ?? "",
  )?.[1];
  const url = new URL(req.url);
  if (
    (token
      ? url.protocol !== "https:"
      : req.headers.get("origin") !== url.origin) ||
    req.headers.get("content-type") !== "application/json"
  )
    return reject(403);
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 1024) return reject(413);
  let userId: string | null;
  if (token) {
    const digest = createHash("sha256").update(token).digest("hex");
    const [key] = await db
      .select({ id: guardMobile.userId })
      .from(guardMobile)
      .where(
        and(
          eq(guardMobile.digest, digest),
          gt(guardMobile.expires, new Date()),
        ),
      );
    userId = key?.id ?? null;
  } else userId = await owner(req);
  if (!userId) return reject(401);
  const body = await req.json().catch(() => null);
  if (body?.consent !== true) return reject(400);
  let trip: ReturnType<typeof decode9>;
  try {
    trip = decode9(body.summary);
  } catch {
    return reject(400);
  }
  const record = { userId, tripId: trip.id, summary: trip.raw };
  const inserted = await db
    .insert(guardTrip)
    .values(record)
    .onConflictDoNothing()
    .returning({ id: guardTrip.tripId });
  if (!inserted.length) {
    const [stored] = await db
      .select({ summary: guardTrip.summary })
      .from(guardTrip)
      .where(and(eq(guardTrip.userId, userId), eq(guardTrip.tripId, trip.id)));
    if (!stored || stored.summary.join(",") !== trip.raw.join(","))
      return reject(409);
  }
  return fresh({ id: trip.id });
}
export async function DELETE(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin) return reject(403);
  const userId = await owner(req),
    id = new URL(req.url).searchParams.get("id");
  if (!userId) return reject(401);
  if (!id || !/^[a-f0-9]{16}$/.test(id)) return reject(400);
  await db
    .delete(guardTrip)
    .where(and(eq(guardTrip.userId, userId), eq(guardTrip.tripId, id)));
  return fresh({ id });
}
