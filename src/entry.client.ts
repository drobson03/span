import "./app.css";
import { BrowserRouter, HtmlHydrate } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { ApiHttp } from "~/api";
import { App } from "~/app/App";
import { preloadPage } from "~/app/pages";
import { AppRoute } from "~/routes";

const Main = Layer.effectDiscard(
  Effect.gen(function* () {
    const state = JSON.parse(
      document.getElementById("state")?.textContent ?? "null",
    );
    const props = yield* HtmlHydrate.decodeProps(App, state);
    // Load the page's chunk first, so hydration adopts the server's markup
    // instead of replacing it with the loading fallback.
    if (props.user !== null) yield* Effect.promise(() => preloadPage(props.route));
    const root = yield* HtmlHydrate.hydrateEffect(
      App,
      Effect.succeed(props),
      document.getElementById("app")!,
      state,
    );
    yield* root.adopted;
  }),
).pipe(
  Layer.provide([
    BrowserRouter.layer({ routes: AppRoute }),
    ApiHttp(window.location.origin),
  ]),
);

Layer.launch(Main).pipe(Effect.runFork);
