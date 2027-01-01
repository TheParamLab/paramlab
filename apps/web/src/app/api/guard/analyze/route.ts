import { auth } from "~/auth/server";
import { analyze, telemetry } from "./provider";

const last = new Map<string, number>();
export async function POST(request: Request) {
  const reject = (status: number) => new Response(null, { status });
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return reject(403);
  const endpoint = process.env.GUARD_AI_ENDPOINT,
    key = process.env.GUARD_AI_KEY,
    model = process.env.GUARD_AI_MODEL;
  if (!endpoint || !key || !model) return reject(503);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return reject(401);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 16384) return reject(413);
  const data = telemetry(await request.json().catch(() => null));
  if (!data) return reject(400);
  const now = Date.now();
  for (const [id, t] of last) if (now - t > 60000) last.delete(id);
  if (last.has(session.user.id)) return reject(429);
  last.set(session.user.id, now);
  try {
    return Response.json(
      { answer: await analyze(data, endpoint, key, model) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return reject(502);
  }
}
