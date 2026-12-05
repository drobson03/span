import assets from "virtual:client-assets";
import { Effect, Layer, Option, Scope } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { RpcSerialization, RpcServer, RpcTest } from "effect/rpc";
import { Router } from "effect/ui";
import { HtmlServer } from "effect/ui/html";
import { Api } from "~/api";
import { App } from "~/app/App";
import { pageModule } from "~/app/pages";
import { guard } from "~/guard";
import { AppRoute } from "~/routes";
import { Authentication, CurrentUser, SpanRpcs } from "~/rpc";
import { HandlersLive, RpcLive, sessionUser } from "~/server/handlers";
import {
  Auth,
  acquireRequestServices,
  Database,
  RequestHeaders,
} from "~/server/services";
import { streamPage } from "~/server/streamPage";

const escapeAttribute = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/**
 * The chunks to `modulepreload`: what the entry imports, and the page the
 * route shows, so the browser fetches them alongside the entry script
 * instead of after it runs.
 */
const preloadsFor = (route: AppRoute, signedIn: boolean) => {
  const module = signedIn ? pageModule(route) : undefined;
  const page = module === undefined ? undefined : assets.pages[module];
  const scripts = new Set([...assets.preload, ...(page?.scripts ?? [])]);
  for (const script of assets.scripts) scripts.delete(script);
  const styles = new Set(page?.styles ?? []);
  for (const style of assets.styles) styles.delete(style);
  return { scripts: [...scripts], styles: [...styles] };
};

/**
 * How long the render waits for data before the page goes out. The queries
 * that miss it keep running and stream in after it.
 */
const budget = "50 millis";

/**
 * The document up to the state. The entry script is `async`, so the client
 * hydrates while the rest still streams, and comes after the state, which it
 * reads.
 */
const documentStart = (
  page: HtmlServer.Rendered<unknown>,
  preloads: ReturnType<typeof preloadsFor>,
) => `<!doctype html>
<html ${page.htmlAttributes}>
  <head>
    <meta charset="utf-8">
    <link rel="preconnect" href="https://rsms.me/">
    <link rel="stylesheet" href="https://rsms.me/inter/inter.css">
    ${[...assets.styles, ...preloads.styles].map((href) => `<link rel="stylesheet" href="${escapeAttribute(href)}">`).join("\n    ")}
    ${[...assets.scripts, ...preloads.scripts].map((href) => `<link rel="modulepreload" href="${escapeAttribute(href)}">`).join("\n    ")}
    ${page.head}
  </head>
  <body class="dark min-h-dvh min-w-dvw" ${page.bodyAttributes}>
    <div id="app">${page.html}</div>
    <script type="application/json" id="state">${HtmlServer.serializeState(page.state)}</script>
    ${assets.scripts.map((src) => `<script type="module" async src="${escapeAttribute(src)}"></script>`).join("\n    ")}`;

const documentEnd = `
  </body>
</html>`;

/** Better Auth's own routes: sign-in, the OAuth callback, sign-out. */
const AuthRoutes = HttpRouter.add("*", "/api/auth/*", (request) =>
  Effect.gen(function* () {
    const { auth } = yield* acquireRequestServices;
    const web = yield* HttpServerRequest.toWeb(request);
    const response = yield* Effect.promise(() => auth.handler(web));
    return HttpServerResponse.fromWeb(response);
  }).pipe(Effect.scoped, Effect.orDie),
);

/**
 * The RPC endpoint. Each request starts its own RPC server, scoped to that
 * request. A Worker drops the timers a request set once it ends, so a server
 * started while the handler was built during an earlier request (as
 * `RpcServer.layerHttp` does) may never start, leaving every call to hang.
 */
const RpcRoutes = HttpRouter.add(
  "POST",
  "/api/rpc",
  Effect.gen(function* () {
    const serve = yield* RpcServer.toHttpEffect(SpanRpcs);
    return yield* serve;
  }).pipe(Effect.provide([RpcLive, RpcSerialization.layerJson]), Effect.scoped),
);

/**
 * Renders a page on the server. Its queries call the RPC handlers in-process,
 * as the visitor, on the request's own database connection.
 */
const PageRoutes = HttpRouter.add("GET", "*", (request) =>
  Effect.gen(function* () {
    // The request's services outlive the handler while the page streams.
    const scope = yield* Scope.make();
    let streaming = false;
    return yield* Effect.gen(function* () {
      const resolved = AppRoute.resolve(request.url);
      if (Option.isNone(resolved)) {
        return HttpServerResponse.text("Not found", { status: 404 });
      }
      const { route, redirected, invalid, notFound } = resolved.value;

      const { db, auth } = yield* acquireRequestServices;
      const headers = new Headers(request.headers as Record<string, string>);
      const user = yield* sessionUser(auth, headers);

      const allowed = guard(route, user);
      if (allowed._tag !== route._tag) {
        return HttpServerResponse.redirect(AppRoute.print(allowed), {
          status: 302,
        });
      }
      if (redirected || invalid.length > 0) {
        return HttpServerResponse.redirect(AppRoute.print(route), {
          status: invalid.length > 0 ? 302 : 301,
        });
      }

      const handlers = Layer.mergeAll(
        HandlersLive,
        Layer.succeed(Authentication)((effect) =>
          user === null
            ? Effect.die("Rendered a signed-in page without a session")
            : effect.pipe(
                Effect.provideService(CurrentUser, user),
                Effect.provideService(Database, db),
                Effect.provideService(Auth, auth),
                Effect.provideService(RequestHeaders, headers),
              ),
        ),
      );
      const client = yield* RpcTest.makeClient(SpanRpcs).pipe(
        Effect.provide(handlers),
      );

      const rendered = yield* HtmlServer.renderToHtml(
        App,
        { route, user },
        { budget, includeProps: true, stream: true },
      ).pipe(
        Effect.provide(Router.static({ routes: AppRoute, url: request.url })),
        Effect.provideService(Api, client),
      );
      const page = streamPage({
        page: rendered,
        start: documentStart(rendered, preloadsFor(route, user !== null)),
        end: documentEnd,
        status: notFound ? 404 : 200,
        scope,
      });
      streaming = page.streaming;
      return page.response;
    }).pipe(
      Scope.provide(scope),
      Effect.onExit((exit) =>
        streaming ? Effect.void : Scope.close(scope, exit),
      ),
    );
  }),
);

const makeHandler = () =>
  HttpRouter.toWebHandler(Layer.mergeAll(AuthRoutes, RpcRoutes, PageRoutes), {
    disableLogger: true,
  }).handler;

// Built on the first request: a Worker can't start timers or I/O at startup.
let handler: ReturnType<typeof makeHandler> | undefined;

export default {
  fetch(request: Request): Promise<Response> {
    handler ??= makeHandler();
    return handler(request);
  },
} satisfies ExportedHandler;
