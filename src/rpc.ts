import { Context, Schema } from "effect";
import { Rpc, RpcGroup, RpcMiddleware } from "effect/rpc";
import type { User } from "~/domain";
import {
  AdminExerciseType,
  AdminUsersPage,
  ApiError,
  ExerciseProgression,
  ExerciseType,
  ExerciseTypeInput,
  Unauthorized,
  WorkoutInput,
  WorkoutsByDate,
  WorkoutsPage,
  WorkoutWithExercises,
} from "~/domain";
import type { Auth, Database, RequestHeaders } from "~/server/services";

/** The signed-in user, provided to every handler by `Authentication`. */
export class CurrentUser extends Context.Service<CurrentUser, User>()(
  "span/CurrentUser",
) {}

/**
 * Reads the session from the request's cookies, and refuses the call without
 * one. It also opens the request's database connection.
 */
export class Authentication extends RpcMiddleware.Service<
  Authentication,
  { provides: CurrentUser | Database | Auth | RequestHeaders }
>()("span/Authentication", { error: Unauthorized }) {}

const Id = { id: Schema.String };

export class SpanRpcs extends RpcGroup.make(
  Rpc.make("WorkoutsByDate", {
    payload: { since: Schema.String },
    success: WorkoutsByDate,
  }),
  Rpc.make("WorkoutsForMonth", {
    payload: { month: Schema.String },
    success: WorkoutsByDate,
  }),
  Rpc.make("WorkoutsPage", {
    payload: {
      cursor: Schema.NullOr(Schema.String),
      tags: Schema.Array(Schema.String),
    },
    success: WorkoutsPage,
  }),
  Rpc.make("WorkoutTags", { success: Schema.Array(Schema.String) }),
  Rpc.make("Workout", {
    payload: Id,
    success: Schema.NullOr(WorkoutWithExercises),
  }),
  Rpc.make("CreateWorkout", { payload: WorkoutInput, error: ApiError }),
  Rpc.make("UpdateWorkout", {
    payload: { ...WorkoutInput.fields, ...Id },
    error: ApiError,
  }),
  Rpc.make("DeleteWorkout", { payload: Id, error: ApiError }),
  Rpc.make("ExerciseProgression", {
    success: Schema.Array(ExerciseProgression),
  }),
  Rpc.make("ExerciseTypes", { success: Schema.Array(ExerciseType) }),

  Rpc.make("AdminExerciseTypes", {
    success: Schema.Array(AdminExerciseType),
    error: ApiError,
  }),
  Rpc.make("CreateExerciseType", {
    payload: ExerciseTypeInput,
    error: ApiError,
  }),
  Rpc.make("UpdateExerciseType", {
    payload: { ...ExerciseTypeInput.fields, ...Id },
    error: ApiError,
  }),
  Rpc.make("DeleteExerciseType", { payload: Id, error: ApiError }),
  Rpc.make("AdminUsers", {
    payload: { page: Schema.Number, search: Schema.String },
    success: AdminUsersPage,
    error: ApiError,
  }),
  Rpc.make("SetUserRole", {
    payload: { userId: Schema.String, role: Schema.Literals(["admin", "user"]) },
    error: ApiError,
  }),
  Rpc.make("BanUser", {
    payload: { userId: Schema.String, reason: Schema.String },
    error: ApiError,
  }),
  Rpc.make("UnbanUser", { payload: { userId: Schema.String }, error: ApiError }),
  Rpc.make("RevokeUserSessions", {
    payload: { userId: Schema.String },
    error: ApiError,
  }),
).middleware(Authentication) {}
