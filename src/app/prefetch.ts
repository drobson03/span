import { Command, Component, Router, Subscription, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Queue, Schema, Stream } from "effect";
import { AppRoute } from "~/routes";
import { isPageLoaded, preloadPage } from "./pages";
import { RoutePage } from "./RoutePage";

/*
 * Hover prefetch. On link intent (hover or focus for 50 ms, or touch) the
 * linked page's chunk starts loading, and its queries are fetched.
 *
 * `Router.prefetch` walks a page for its queries, but skips a lazy page whose
 * chunk hasn't loaded, and runs at most once per route every 30 seconds per
 * declarer. So when the chunk has to load first, a short-lived declarer is
 * mounted once it has, and the intent is reported again for that one to walk.
 */

const loadedListeners = new Set<(href: string) => void>();

/** Starts loading a route's page, and reports it if it had to load. */
const warm = (route: AppRoute) => {
  if (isPageLoaded(route)) return;
  const href = AppRoute.print(route);
  void preloadPage(route).then(() => {
    for (const listener of loadedListeners) listener(href);
  });
};

/** The pages each route shows, for `Router.prefetch` to walk. */
const declare = (userId: string, onIntent: (route: AppRoute) => void) => {
  const page = (route: AppRoute) => {
    onIntent(route);
    return [Router.page(RoutePage, { route, userId })];
  };
  return Router.prefetch(AppRoute, {
    Login: () => [],
    Dashboard: page,
    Workouts: page,
    NewWorkout: page,
    EditWorkout: page,
    Calendar: page,
    CalendarMonth: page,
    Analytics: page,
    Admin: () => [],
    AdminExercises: page,
    AdminUsers: page,
    NotFound: () => [],
  });
};

/** Reports link intent for `href` to the mounted `Router.prefetch` declarations. */
class ReportIntent extends Command.Service<ReportIntent>()("span/ReportIntent", {
  args: { href: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const router = yield* Router.Router;
      // A macrotask first, so the issuing instance's declaration is registered
      return ({ href }) =>
        Effect.sleep("1 millis").pipe(Effect.andThen(router.intent(href)));
    }),
  );
}

const WalkerMessage = UiSchema.TaggedEnum({ Reported: {} });
const WalkerEvents = UiSchema.TaggedEnum({ Done: {} });

/** A fresh declarer that walks one page, now its chunk has loaded, then leaves. */
const PageWalker = Html.component({
  name: "PageWalker",
  props: Schema.Struct({ href: Schema.String, userId: Schema.String }),
  model: Schema.Null,
  message: WalkerMessage,
  events: WalkerEvents,
}).make({
  init: ($) =>
    $.set(null).run(
      ReportIntent.make({ href: $.props.href }).pipe(
        Command.as(WalkerMessage.Reported()),
      ),
    ),
  update: { Reported: ($) => $.emit(WalkerEvents.Done()) },
  subscriptions: ({ props }) => [declare(props.userId, () => undefined)],
  view: (h) => h.span,
});

const Message = UiSchema.TaggedEnum({
  LoadedPage: { href: Schema.String },
  WalkedPage: { href: Schema.String },
});

/**
 * Prefetches linked pages, code and data. Renders nothing visible; mount it
 * once, below the queries' provider.
 */
export const Prefetch = Html.component({
  name: "Prefetch",
  props: Schema.Struct({ userId: Schema.String }),
  // Pages whose chunk loaded after an intent, waiting for their walk
  model: Schema.Struct({ walking: Schema.Array(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ walking: [] }),
  update: {
    LoadedPage: ($, { href }) =>
      $.model.walking.includes(href)
        ? $.model
        : $.evolve({ walking: (walking) => [...walking, href] }),
    WalkedPage: ($, { href }) =>
      $.evolve({ walking: (walking) => walking.filter((h) => h !== href) }),
  },
  subscriptions: ({ props }) => [
    declare(props.userId, warm),
    Subscription.make(
      "loaded-pages",
      Stream.callback<typeof Message.Type>(
        Effect.fnUntraced(function* (queue) {
          yield* Effect.acquireRelease(
            Effect.sync(() => {
              const listener = (href: string) =>
                Queue.offerUnsafe(queue, Message.LoadedPage({ href }));
              loadedListeners.add(listener);
              return listener;
            }),
            (listener) => Effect.sync(() => loadedListeners.delete(listener)),
          );
        }),
      ),
    ),
  ],
  view: (h, model) =>
    h.div.attr("hidden", "").children(
      model.walking.map((href) =>
        PageWalker(h, {
          key: `walk:${href}`,
          props: { href, userId: h.props.userId },
          onEmit: { Done: () => Message.WalkedPage({ href }) },
        }),
      ),
    ),
}).pipe(Component.provide(ReportIntent.layer));
