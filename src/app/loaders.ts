import { format } from "date-fns";
import { Effect, Fiber } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, type Query } from "effect/ui";
import { heatmapStart, monthOf } from "~/lib/dates";
import {
  GetAdminExerciseTypes,
  GetExerciseProgression,
  GetExerciseTypes,
  GetWorkout,
  GetWorkoutsForMonth,
  GetWorkoutsSince,
  GetWorkoutTags,
  ListWorkouts,
} from "~/queries";
import { AppRoute } from "~/routes";
import { preloadPage } from "./pages";

/*
 * Route loaders. A navigation keeps the current page on screen until the
 * next one's code and data have loaded, then shows it whole, rather than
 * showing it at once and filling it in as its queries land.
 */

/** How long a navigation waits before showing the page with what it has. */
const patience = "1 second";

/**
 * Waits for a query's data, unless it already holds some: stale data shows
 * at once and refreshes in place, as the page's own query refetches it.
 */
const ensure = <A, E, R>(
  peek: Effect.Effect<AsyncResult.AsyncResult<unknown, unknown>, never, Query.Cache>,
  get: Effect.Effect<A, E, R>,
) =>
  peek.pipe(
    Effect.flatMap((held) =>
      // In a fiber of its own, so a fetch that reverts, which interrupts its
      // callers, can't interrupt the navigation waiting on it.
      AsyncResult.isSuccess(held)
        ? Effect.void
        : Effect.forkChild(get).pipe(Effect.flatMap(Fiber.await)),
    ),
  );

/** What each route's page reads first: the args its queries start with. */
const queriesFor = (route: AppRoute) => {
  const since = { since: format(heatmapStart(new Date()), "yyyy-MM-dd") };
  const exerciseTypes = ensure(GetExerciseTypes.peek({}), GetExerciseTypes.get({}));
  const month = (param: string | null) => {
    const args = { month: format(monthOf(param), "yyyy-MM") };
    return [ensure(GetWorkoutsForMonth.peek(args), GetWorkoutsForMonth.get(args))];
  };
  return AppRoute.match(route, {
    Login: () => [],
    Dashboard: () => [ensure(GetWorkoutsSince.peek(since), GetWorkoutsSince.get(since))],
    Workouts: () => [
      ensure(ListWorkouts.peek({ tags: [] }), ListWorkouts.get({ tags: [] })),
      ensure(GetWorkoutTags.peek({}), GetWorkoutTags.get({})),
    ],
    NewWorkout: () => [exerciseTypes],
    EditWorkout: ({ params }) => [
      ensure(GetWorkout.peek({ id: params.id }), GetWorkout.get({ id: params.id })),
      exerciseTypes,
    ],
    Calendar: () => month(null),
    CalendarMonth: ({ params }) => month(params.month),
    Analytics: () => [
      ensure(GetWorkoutsSince.peek(since), GetWorkoutsSince.get(since)),
      ensure(GetExerciseProgression.peek({}), GetExerciseProgression.get({})),
    ],
    Admin: () => [],
    AdminExercises: () => [
      ensure(GetAdminExerciseTypes.peek({}), GetAdminExerciseTypes.get({})),
    ],
    // Searched and paged as the admin types, so it shows its own loading
    AdminUsers: () => [],
    NotFound: () => [],
  });
};

/**
 * Loads a route's page and its data, for at most `patience`. Never fails:
 * a query that fails leaves the page to show its error.
 */
export class LoadRoute extends Command.Service<LoadRoute>()("span/LoadRoute", {
  args: { route: AppRoute },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const context = yield* Effect.context<
        | GetAdminExerciseTypes
        | GetExerciseProgression
        | GetExerciseTypes
        | GetWorkout
        | GetWorkoutsForMonth
        | GetWorkoutsSince
        | GetWorkoutTags
        | ListWorkouts
      >();
      return ({ route }) =>
        Effect.all(
          [
            Effect.promise(() => preloadPage(route)),
            Effect.all(queriesFor(route), { concurrency: "unbounded" }),
          ],
          { concurrency: "unbounded" },
        ).pipe(
          Effect.provide(context),
          Effect.timeoutOption(patience),
          Effect.asVoid,
        );
    }),
  );
}
