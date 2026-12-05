import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, oAuthProxy } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/node-postgres";
import { Context, Effect } from "effect";
import { Pool } from "pg";
import * as schema from "./db/schema";
import { relations } from "./db/schema/relations";
import { env } from "./env";

const makeDrizzle = (pool: Pool) =>
  drizzle({ client: pool, relations, logger: import.meta.env.DEV });

export type Db = ReturnType<typeof makeDrizzle>;

const makeBetterAuth = (db: Db) =>
  betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.BETTER_AUTH_TRUSTED_ORIGINS.split(","),
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    database: drizzleAdapter(db, { provider: "pg", schema }),
    plugins: [
      admin(),
      oAuthProxy({
        productionURL: env.OAUTH_PROXY_PRODUCTION_URL,
        secret: env.OAUTH_PROXY_SECRET,
      }),
    ],
  });

export type BetterAuth = ReturnType<typeof makeBetterAuth>;

/** The request's Drizzle client. */
export class Database extends Context.Service<Database, Db>()("span/Database") {}

/** Better Auth, bound to the request's database connection. */
export class Auth extends Context.Service<Auth, BetterAuth>()("span/Auth") {}

/** The headers of the request being served, for Better Auth's admin API. */
export class RequestHeaders extends Context.Service<RequestHeaders, Headers>()(
  "span/RequestHeaders",
) {}

/**
 * Opens a database pool for one request and builds Better Auth on it. Workers
 * can't share sockets between requests, so every request gets its own pool;
 * Hyperdrive keeps the connections to Postgres warm. The pool closes with the
 * scope.
 */
export const acquireRequestServices = Effect.gen(function* () {
  const pool = yield* Effect.acquireRelease(
    Effect.sync(
      () =>
        new Pool({ connectionString: env.HYPERDRIVE.connectionString, max: 5 }),
    ),
    (pool) => Effect.promise(() => pool.end()).pipe(Effect.ignore),
  );
  const db = makeDrizzle(pool);
  return { db, auth: makeBetterAuth(db) };
});
