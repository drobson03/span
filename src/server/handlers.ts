import { format } from "date-fns";
import { and, count, EmptyFilter, eq, getColumns, sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  type AdminUser,
  ApiError,
  type ExerciseProgression,
  type ProgressionPoint,
  Unauthorized,
  USERS_PAGE_SIZE,
  type User,
  type WorkoutInputExercise,
  type WorkoutsByDate,
} from "~/domain";
import { isAdmin } from "~/lib/utils";
import { Authentication, CurrentUser, SpanRpcs } from "~/rpc";
import {
  exercise,
  exerciseType,
  type InsertExercise,
  type Workout,
  workout as workoutTable,
} from "./db/schema";
import {
  Auth,
  acquireRequestServices,
  type BetterAuth,
  Database,
  type Db,
  RequestHeaders,
} from "./services";

const WORKOUTS_PAGE_SIZE = 25;

const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

/** Runs a query whose failure is a bug, not something the user can act on. */
const run = <A>(f: () => Promise<A>) => Effect.promise(f);

/** Runs work whose failure is shown to the user. */
const attempt = <A>(f: () => Promise<A>) =>
  Effect.tryPromise({
    try: f,
    catch: (error) => new ApiError({ message: message(error) }),
  });

const fail = (message: string) => Effect.fail(new ApiError({ message }));

export const toUser = (user: {
  id: string;
  name: string;
  email: string;
  image?: string | null | undefined;
  role?: string | null | undefined;
}): User => ({
  id: user.id,
  name: user.name,
  email: user.email,
  image: user.image ?? null,
  role: user.role ?? null,
});

/** The session's user, or `null` when signed out or banned. */
export const sessionUser = (auth: BetterAuth, headers: Headers) =>
  Effect.tryPromise(() =>
    auth.api.getSession({ headers, query: { disableCookieCache: true } }),
  ).pipe(
    Effect.map((session) => (session ? toUser(session.user) : null)),
    Effect.orElseSucceed(() => null),
  );

export const AuthenticationLive = Layer.succeed(Authentication)(
  (effect, { headers }) =>
    Effect.gen(function* () {
      const { db, auth } = yield* acquireRequestServices;
      const requestHeaders = new Headers(headers as Record<string, string>);
      const user = yield* sessionUser(auth, requestHeaders);
      if (user === null) {
        return yield* new Unauthorized();
      }
      return yield* effect.pipe(
        Effect.provideService(CurrentUser, user),
        Effect.provideService(Database, db),
        Effect.provideService(Auth, auth),
        Effect.provideService(RequestHeaders, requestHeaders),
      );
    }),
);

const requireAdmin = Effect.gen(function* () {
  const user = yield* CurrentUser;
  if (!isAdmin(user)) {
    return yield* fail("Not authorised");
  }
  return user;
});

function reduceWorkoutsByDate(workouts: Workout[]): WorkoutsByDate {
  const byDate: Record<string, Workout[]> = {};
  for (const workout of workouts) {
    const date = format(workout.date, "yyyy-MM-dd");
    byDate[date] ??= [];
    byDate[date].push(workout);
  }
  return byDate;
}

async function toExerciseRows(
  db: Db,
  workoutId: string,
  exercises: ReadonlyArray<WorkoutInputExercise>,
): Promise<InsertExercise[]> {
  const exerciseTypes = await db.query.exerciseType.findMany({
    where: { id: { in: exercises.map((ex) => ex.exerciseTypeId) } },
  });
  const measurements = new Map(
    exerciseTypes.map((type) => [type.id, type.measurement]),
  );

  return exercises.map((ex) => {
    const timed = measurements.get(ex.exerciseTypeId) === "time";

    return {
      workoutId,
      exerciseTypeId: ex.exerciseTypeId,
      weight: Number.parseFloat(ex.weight) || 0,
      targetReps: timed ? null : ex.target,
      targetSeconds: timed ? ex.target : null,
      notes: ex.notes.length > 0 ? ex.notes : null,
      sets: ex.sets.map((set) =>
        timed ? { seconds: set.value } : { reps: set.value },
      ),
    };
  });
}

function progression(
  workouts: Array<{
    date: Date;
    exercises: Array<{
      exerciseTypeId: string;
      weight: number;
      sets: Array<{ reps: number } | { seconds: number }>;
      exerciseType: { name: string; measurement: "reps" | "time" };
    }>;
  }>,
): Array<ExerciseProgression> {
  const byType = new Map<
    string,
    Omit<ExerciseProgression, "data"> & { data: ProgressionPoint[] }
  >();

  for (const workout of workouts) {
    const date = format(workout.date, "yyyy-MM-dd");

    for (const ex of workout.exercises) {
      let entry = byType.get(ex.exerciseTypeId);
      if (!entry) {
        entry = {
          exerciseTypeId: ex.exerciseTypeId,
          exerciseTypeName: ex.exerciseType.name,
          measurement: ex.exerciseType.measurement,
          data: [],
        };
        byType.set(ex.exerciseTypeId, entry);
      }

      let totalReps = 0;
      let totalSeconds = 0;
      let longestSet = 0;
      for (const set of ex.sets) {
        if ("seconds" in set) {
          totalSeconds += set.seconds;
          longestSet = Math.max(longestSet, set.seconds);
        } else {
          totalReps += set.reps;
        }
      }
      const totalVolume = totalReps * ex.weight;

      const index = entry.data.findIndex((point) => point.date === date);
      const existing = entry.data[index];
      if (existing) {
        entry.data[index] = {
          date,
          maxWeight: Math.max(existing.maxWeight, ex.weight),
          totalVolume: existing.totalVolume + totalVolume,
          totalReps: existing.totalReps + totalReps,
          longestSet: Math.max(existing.longestSet, longestSet),
          totalSeconds: existing.totalSeconds + totalSeconds,
          sets: existing.sets + ex.sets.length,
        };
      } else {
        entry.data.push({
          date,
          maxWeight: ex.weight,
          totalVolume,
          totalReps,
          longestSet,
          totalSeconds,
          sets: ex.sets.length,
        });
      }
    }
  }

  return Array.from(byType.values()).sort((a, b) =>
    a.exerciseTypeName.localeCompare(b.exerciseTypeName),
  );
}

const assertNameAvailable = (db: Db, name: string, id?: string) =>
  Effect.gen(function* () {
    const existing = yield* run(() =>
      db.query.exerciseType.findFirst({
        where: {
          RAW: (table) => sql`lower(${table.name}) = lower(${name})`,
          id: id ? { ne: id } : EmptyFilter,
        },
      }),
    );
    if (existing) {
      return yield* fail(`An exercise named "${existing.name}" already exists`);
    }
  });

const usageCount = (db: Db, id: string) =>
  run(() =>
    db
      .select({ count: count() })
      .from(exercise)
      .where(eq(exercise.exerciseTypeId, id)),
  ).pipe(Effect.map(([row]) => row?.count ?? 0));

/** Calls Better Auth's admin API as the signed-in admin. */
const adminApi = <A>(f: (auth: BetterAuth, headers: Headers) => Promise<A>) =>
  Effect.gen(function* () {
    yield* requireAdmin;
    const auth = yield* Auth;
    const headers = yield* RequestHeaders;
    return yield* attempt(() => f(auth, headers));
  });

export const HandlersLive = SpanRpcs.toLayer({
  WorkoutsByDate: ({ since }) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const workouts = yield* run(() =>
        db.query.workout.findMany({
          orderBy: { date: "desc" },
          where: {
            userId: user.id,
            date: { gte: new Date(`${since}T00:00:00Z`) },
          },
        }),
      );
      return reduceWorkoutsByDate(workouts);
    }),

  WorkoutsForMonth: ({ month }) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const workouts = yield* run(() =>
        db.query.workout.findMany({
          orderBy: { date: "desc" },
          where: {
            userId: user.id,
            RAW: (workouts) =>
              sql`to_char(${workouts.date}, 'YYYY-MM') = ${month}`,
          },
        }),
      );
      return reduceWorkoutsByDate(workouts);
    }),

  WorkoutsPage: ({ cursor, tags }) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const workouts = yield* run(() =>
        db.query.workout.findMany({
          orderBy: { date: "desc", id: "desc" },
          where: {
            userId: user.id,
            // Match any of the tags
            tags: tags.length > 0 ? { arrayOverlaps: [...tags] } : EmptyFilter,
            // Keyset pagination on (date, id), relative to the last workout seen.
            // `RAW` gets the query's alias for the table, not `workoutTable`.
            RAW: cursor
              ? (workouts) =>
                  sql`(${workouts.date}, ${workouts.id}) < (select "c"."date", "c"."id" from ${workoutTable} "c" where "c"."id" = ${cursor})`
              : EmptyFilter,
          },
          limit: WORKOUTS_PAGE_SIZE + 1,
          with: { exercises: { with: { exerciseType: true } } },
        }),
      );

      const hasMore = workouts.length > WORKOUTS_PAGE_SIZE;
      const page = hasMore ? workouts.slice(0, WORKOUTS_PAGE_SIZE) : workouts;

      return {
        workouts: page,
        nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
      };
    }),

  WorkoutTags: () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const rows = yield* run(() =>
        db
          .selectDistinct({ tag: sql<string>`unnest(${workoutTable.tags})` })
          .from(workoutTable)
          .where(eq(workoutTable.userId, user.id))
          .orderBy(sql`1`),
      );
      return rows.map((row) => row.tag);
    }),

  Workout: ({ id }) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const workout = yield* run(() =>
        db.query.workout.findFirst({
          where: { id, userId: user.id },
          with: { exercises: { with: { exerciseType: true } } },
        }),
      );
      return workout ?? null;
    }),

  CreateWorkout: (input) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      yield* attempt(async () => {
        const [created] = await db
          .insert(workoutTable)
          .values({
            userId: user.id,
            date: new Date(input.datetime),
            notes: input.notes.length > 0 ? input.notes : null,
            tags: input.tags.length > 0 ? [...input.tags] : null,
          })
          .returning({ id: workoutTable.id });

        if (!created) {
          throw new Error("Failed to create workout");
        }

        if (input.exercises.length > 0) {
          await db
            .insert(exercise)
            .values(await toExerciseRows(db, created.id, input.exercises));
        }
      });
    }),

  UpdateWorkout: (input) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      yield* attempt(async () => {
        const exists = await db.query.workout.findFirst({
          where: { id: input.id, userId: user.id },
        });

        if (!exists) {
          throw new Error("Workout not found");
        }

        await db
          .update(workoutTable)
          .set({
            notes: input.notes || null,
            tags: input.tags.length > 0 ? [...input.tags] : null,
            date: new Date(input.datetime),
            updatedAt: new Date(),
          })
          .where(eq(workoutTable.id, input.id));

        await db.delete(exercise).where(eq(exercise.workoutId, input.id));

        if (input.exercises.length > 0) {
          await db
            .insert(exercise)
            .values(await toExerciseRows(db, input.id, input.exercises));
        }
      });
    }),

  DeleteWorkout: ({ id }) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      yield* attempt(() =>
        db
          .delete(workoutTable)
          .where(
            and(eq(workoutTable.id, id), eq(workoutTable.userId, user.id)),
          ),
      );
    }),

  ExerciseProgression: () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const user = yield* CurrentUser;
      const workouts = yield* run(() =>
        db.query.workout.findMany({
          orderBy: { date: "asc" },
          where: { userId: user.id },
          with: { exercises: { with: { exerciseType: true } } },
        }),
      );
      return progression(workouts);
    }),

  ExerciseTypes: () =>
    Effect.gen(function* () {
      const db = yield* Database;
      return yield* run(() =>
        db.query.exerciseType.findMany({ orderBy: { name: "asc" } }),
      );
    }),

  AdminExerciseTypes: () =>
    Effect.gen(function* () {
      yield* requireAdmin;
      const db = yield* Database;
      return yield* run(() =>
        db
          .select({ ...getColumns(exerciseType), usage: count(exercise.id) })
          .from(exerciseType)
          .leftJoin(exercise, eq(exercise.exerciseTypeId, exerciseType.id))
          .groupBy(exerciseType.id)
          .orderBy(exerciseType.name),
      );
    }),

  CreateExerciseType: (input) =>
    Effect.gen(function* () {
      yield* requireAdmin;
      const db = yield* Database;
      yield* assertNameAvailable(db, input.name);
      yield* attempt(() => db.insert(exerciseType).values(input));
    }),

  UpdateExerciseType: ({ id, name, measurement }) =>
    Effect.gen(function* () {
      yield* requireAdmin;
      const db = yield* Database;
      const existing = yield* run(() =>
        db.query.exerciseType.findFirst({ where: { id } }),
      );
      if (!existing) {
        return yield* fail("Exercise not found");
      }
      yield* assertNameAvailable(db, name, id);
      // Logged sets are stored as reps or seconds, so switching would misread them
      if (
        existing.measurement !== measurement &&
        (yield* usageCount(db, id)) > 0
      ) {
        return yield* fail(
          "Can't change how an exercise is measured once it has been logged",
        );
      }
      yield* attempt(() =>
        db
          .update(exerciseType)
          .set({ name, measurement })
          .where(eq(exerciseType.id, id)),
      );
    }),

  DeleteExerciseType: ({ id }) =>
    Effect.gen(function* () {
      yield* requireAdmin;
      const db = yield* Database;
      // Deleting cascades to every logged exercise, across all users
      if ((yield* usageCount(db, id)) > 0) {
        return yield* fail("Can't delete an exercise that has been logged");
      }
      yield* attempt(() =>
        db.delete(exerciseType).where(eq(exerciseType.id, id)),
      );
    }),

  AdminUsers: ({ page, search }) =>
    adminApi((auth, headers) =>
      auth.api.listUsers({
        headers,
        query: {
          limit: USERS_PAGE_SIZE,
          offset: page * USERS_PAGE_SIZE,
          sortBy: "createdAt",
          sortDirection: "desc",
          ...(search
            ? {
                searchValue: search,
                searchField: search.includes("@") ? "email" : "name",
                searchOperator: "contains",
              }
            : {}),
        },
      }),
    ).pipe(
      Effect.map(({ users, total }) => ({
        total,
        users: users.map(
          (user): AdminUser => ({
            ...toUser(user),
            banned: user.banned ?? false,
            banReason: user.banReason ?? null,
          }),
        ),
      })),
    ),

  SetUserRole: ({ userId, role }) =>
    adminApi((auth, headers) =>
      auth.api.setRole({ headers, body: { userId, role } }),
    ).pipe(Effect.asVoid),

  BanUser: ({ userId, reason }) =>
    adminApi((auth, headers) =>
      auth.api.banUser({
        headers,
        body: {
          userId,
          ...(reason.trim() ? { banReason: reason.trim() } : {}),
        },
      }),
    ).pipe(Effect.asVoid),

  UnbanUser: ({ userId }) =>
    adminApi((auth, headers) =>
      auth.api.unbanUser({ headers, body: { userId } }),
    ).pipe(Effect.asVoid),

  RevokeUserSessions: ({ userId }) =>
    adminApi((auth, headers) =>
      auth.api.revokeUserSessions({ headers, body: { userId } }),
    ).pipe(Effect.asVoid),
});

/** Every handler, with the middleware that authenticates each call. */
export const RpcLive = Layer.mergeAll(HandlersLive, AuthenticationLive);
