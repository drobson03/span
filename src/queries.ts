import { Query } from "@effect/ui";
import { Effect, Layer, Option, Schema } from "effect";
import { Api, call } from "~/api";
import {
  AdminExerciseType,
  AdminUsersPage,
  ApiError,
  ExerciseProgression,
  ExerciseType,
  WorkoutsByDate,
  WorkoutsPage,
  WorkoutWithExercises,
} from "~/domain";

/** Every query that reads workouts, made stale by any write to one. */
export const WorkoutsTag = Query.Tag("workouts");
export const ExerciseTypesTag = Query.Tag("exercise-types");
export const UsersTag = Query.Tag("users");

export class GetWorkoutsSince extends Query.Service<GetWorkoutsSince>()(
  "span/WorkoutsSince",
  {
    args: { since: Schema.String },
    success: WorkoutsByDate,
    error: ApiError,
    staleTime: "1 minute",
    tags: [WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ since }) => call(api.WorkoutsByDate({ since }));
    }),
  );
}

export class GetWorkoutsForMonth extends Query.Service<GetWorkoutsForMonth>()(
  "span/WorkoutsForMonth",
  {
    args: { month: Schema.String },
    success: WorkoutsByDate,
    error: ApiError,
    staleTime: "1 minute",
    tags: [WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ month }) => call(api.WorkoutsForMonth({ month }));
    }),
  );
}

export class ListWorkouts extends Query.InfiniteService<ListWorkouts>()(
  "span/ListWorkouts",
  {
    args: { tags: Schema.Array(Schema.String) },
    page: WorkoutsPage,
    items: (page) => page.workouts,
    key: (workout) => workout.id,
    error: ApiError,
    cursor: Schema.String,
    next: (page) => Option.fromNullishOr(page.nextCursor),
    staleTime: "1 minute",
    tags: [WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ tags }, cursor) =>
        call(
          api.WorkoutsPage({ tags, cursor: Option.getOrNull(cursor) }),
        );
    }),
  );
}

export class GetWorkoutTags extends Query.Service<GetWorkoutTags>()(
  "span/WorkoutTags",
  {
    success: Schema.Array(Schema.String),
    error: ApiError,
    staleTime: "5 minutes",
    tags: [WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return () => call(api.WorkoutTags());
    }),
  );
}

export class GetWorkout extends Query.Service<GetWorkout>()("span/Workout", {
  args: { id: Schema.String },
  success: Schema.NullOr(WorkoutWithExercises),
  error: ApiError,
  staleTime: "1 minute",
  tags: [WorkoutsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ id }) => call(api.Workout({ id }));
    }),
  );
}

export class GetExerciseProgression extends Query.Service<GetExerciseProgression>()(
  "span/ExerciseProgression",
  {
    success: Schema.Array(ExerciseProgression),
    error: ApiError,
    staleTime: "5 minutes",
    tags: [WorkoutsTag, ExerciseTypesTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return () => call(api.ExerciseProgression());
    }),
  );
}

export class GetExerciseTypes extends Query.Service<GetExerciseTypes>()(
  "span/ExerciseTypes",
  {
    success: Schema.Array(ExerciseType),
    error: ApiError,
    staleTime: "5 minutes",
    tags: [ExerciseTypesTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return () => call(api.ExerciseTypes());
    }),
  );
}

export class GetAdminExerciseTypes extends Query.Service<GetAdminExerciseTypes>()(
  "span/AdminExerciseTypes",
  {
    success: Schema.Array(AdminExerciseType),
    error: ApiError,
    staleTime: "1 minute",
    tags: [ExerciseTypesTag, WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return () => call(api.AdminExerciseTypes());
    }),
  );
}

export class GetAdminUsers extends Query.Service<GetAdminUsers>()(
  "span/AdminUsers",
  {
    args: { page: Schema.Number, search: Schema.String },
    success: AdminUsersPage,
    error: ApiError,
    staleTime: "30 seconds",
    tags: [UsersTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ page, search }) => call(api.AdminUsers({ page, search }));
    }),
  );
}

/**
 * Every query, provided once above the pages, so `Router.prefetch` can
 * fetch a page's data before it mounts.
 */
export const QueriesLive = Layer.mergeAll(
  GetWorkoutsSince.layer,
  GetWorkoutsForMonth.layer,
  ListWorkouts.layer,
  GetWorkoutTags.layer,
  GetWorkout.layer,
  GetExerciseProgression.layer,
  GetExerciseTypes.layer,
  GetAdminExerciseTypes.layer,
  GetAdminUsers.layer,
);
