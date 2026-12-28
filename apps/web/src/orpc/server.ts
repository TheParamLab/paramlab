import "server-only";

import { createRouterClient } from "@orpc/server";
import { appRouter, createORPCContext } from "@paramlab/api";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "~/auth/server";

const createServerContext = cache(async () => {
  const heads = new Headers(await headers());
  heads.set("x-orpc-source", "rsc");

  const session = await auth.api.getSession({ headers: heads });

  return createORPCContext({
    headers: heads,
    session,
  });
});

/**
 * This is part of the Optimize SSR setup.
 *
 * @see {@link https://orpc.dev/docs/adapters/next#optimize-ssr}
 */
globalThis.$client = createRouterClient(appRouter, {
  context: createServerContext,
});

export const api = globalThis.$client;
