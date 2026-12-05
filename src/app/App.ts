import { Command, Head, Router, UiSchema } from "@effect/ui";
import { Html, HtmlHead } from "@effect/ui/html";
import { ToastProvider } from "@effect/ui-kit";
import { Schema } from "effect";
import { Check, CircleAlert, X } from "lucide";
import { User } from "~/domain";
import { guard } from "~/guard";
import { AppRoute } from "~/routes";
import { Icon } from "~/ui";
import { LoginPage } from "./pages/LoginPage";
import { Shell } from "./Shell";

export const AppProps = Schema.Struct({
  route: AppRoute,
  user: Schema.NullOr(User),
});

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
});

const redirectTo = (route: AppRoute) =>
  Router.replace(AppRoute, route).pipe(Command.asNoop);

export const App = Html.component({
  name: "App",
  props: AppProps,
  model: Schema.Struct({ route: AppRoute, user: Schema.NullOr(User) }),
  message: AppMessage,
}).make({
  init: ($) => ({ route: guard($.props.route, $.props.user), user: $.props.user }),

  update: {
    ChangedRoute: ($, { route }) => {
      const allowed = guard(route, $.model.user);
      const next = $.evolve({ route: allowed });
      return allowed._tag === route._tag ? next : next.run(redirectTo(allowed));
    },
  },

  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route }),
    ),
  ],

  head: () => [
    Head.titleTemplate((title) => `${title} · Span`),
    HtmlHead.lang("en"),
    HtmlHead.meta({
      name: "viewport",
      content: "width=device-width, initial-scale=1",
    }),
  ],

  view: (h, { route, user }) =>
    ToastProvider(h, {
      view: (toasts) =>
        h.div.class("contents").children(
          route._tag === "Login" || user === null
            ? LoginPage(h, { key: "login" })
            : Shell(h, { key: "shell", props: { route, user } }),
          toasts
            .viewport(
              h.div.class(
                "fixed inset-auto right-4 bottom-4 m-0 flex w-80 flex-col gap-2 overflow-visible border-0 bg-transparent p-0",
              ),
            )
            .children(
              toasts.toasts.map((toast) =>
                toasts
                  .root({
                    element: h.div.class(
                      "bg-popover text-popover-foreground flex items-center gap-2 rounded-md border p-4 text-sm shadow-lg transition-[opacity,translate] duration-200 data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0",
                    ),
                    toast,
                  })
                  .children(
                    toast.type === "error"
                      ? Icon(h, CircleAlert, "text-destructive size-4 shrink-0")
                      : Icon(h, Check, "size-4 shrink-0"),
                    toasts
                      .title({ element: h.div.class("grow"), toast })
                      .children(toast.title ?? ""),
                    toasts
                      .close({
                        element: h.button.class(
                          "text-muted-foreground hover:text-foreground cursor-pointer",
                        ),
                        toast,
                      })
                      .attr("aria-label", "Dismiss")
                      .children(Icon(h, X, "size-4")),
                  ),
              ),
            ),
        ),
    }),
});
