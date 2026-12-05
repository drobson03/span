import type { Component } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { AppRoute } from "~/routes";
import { button, Spinner } from "~/ui";
import {
  AdminExercisesPage,
  AdminUsersPage,
  AnalyticsPage,
  CalendarPage,
  DashboardPage,
  EditWorkoutPage,
  NewWorkoutPage,
  WorkoutsPage,
} from "./pages";

const RoutePageDef = Html.component({
  name: "RoutePage",
  props: Schema.Struct({ route: AppRoute, userId: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
});

/** Shown while a page's chunk loads, or if it fails to. */
const PageFallback = RoutePageDef.fragment((h, result: Component.Lazy.Result) =>
  result._tag === "Initial"
    ? h.div.class("flex grow items-center justify-center").children(Spinner(h))
    : h.div.class("flex flex-col items-start gap-4").children(
        h.p.class("text-destructive").children("Couldn't load this page."),
        h.a
          .attr("href", AppRoute.print(h.props.route))
          .class(button({ variant: "outline" }))
          .children("Reload"),
      ),
);

/**
 * The page a route shows. A component of its own so `Router.prefetch` can
 * walk it for a route that isn't showing yet.
 */
export const RoutePage = RoutePageDef.make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const route = h.props.route;
    const key = AppRoute.printPath(route);
    const fallback = (result: Component.Lazy.Result) => PageFallback(h, result);
    // `contents`, so the page lays out as a child of the Shell's column
    return h.div.class("contents").children(
      AppRoute.match(route, {
      Login: () => null,
      Dashboard: () => DashboardPage(h, { key, fallback }),
      Workouts: () => WorkoutsPage(h, { key, fallback }),
      NewWorkout: () => NewWorkoutPage(h, { key, fallback }),
      EditWorkout: ({ params }) =>
        EditWorkoutPage(h, { key, props: { id: params.id }, fallback }),
      Calendar: () => CalendarPage(h, { key, props: { month: null }, fallback }),
      CalendarMonth: ({ params }) =>
        CalendarPage(h, { key, props: { month: params.month }, fallback }),
      Analytics: () => AnalyticsPage(h, { key, fallback }),
      Admin: () => null,
      AdminExercises: () => AdminExercisesPage(h, { key, fallback }),
      AdminUsers: () =>
        AdminUsersPage(h, { key, props: { currentUserId: h.props.userId }, fallback }),
      NotFound: () =>
        h.div.class("flex flex-col items-start gap-4").children(
          h.h1.class("text-xl font-semibold").children("Page not found"),
          h.a
            .attr("href", AppRoute.print(AppRoute.Dashboard()))
            .class(button({ variant: "outline" }))
            .children("Back to the dashboard"),
        ),
    }),
    );
  },
});
