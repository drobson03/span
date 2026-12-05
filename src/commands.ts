import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { Api, call } from "~/api";
import { ApiError, ExerciseTypeInput, WorkoutInput } from "~/domain";
import { ExerciseTypesTag, UsersTag, WorkoutsTag } from "~/queries";

// Every write the app makes. Each fails with `ApiError`, which the component
// that issues it maps to its own messages with `Command.match`.

const options = <In extends Command.ArgsInput>(args: In) =>
  ({ args, success: Schema.Void, error: ApiError }) as const;

export class CreateWorkout extends Command.Service<CreateWorkout>()(
  "span/CreateWorkout",
  { ...options(WorkoutInput), invalidates: () => [WorkoutsTag] },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (input) => call(api.CreateWorkout(input));
    }),
  );
}

export class UpdateWorkout extends Command.Service<UpdateWorkout>()(
  "span/UpdateWorkout",
  {
    ...options({ ...WorkoutInput.fields, id: Schema.String }),
    invalidates: () => [WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (input) => call(api.UpdateWorkout(input));
    }),
  );
}

export class DeleteWorkout extends Command.Service<DeleteWorkout>()(
  "span/DeleteWorkout",
  { ...options({ id: Schema.String }), invalidates: () => [WorkoutsTag] },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ id }) => call(api.DeleteWorkout({ id }));
    }),
  );
}

export class CreateExerciseType extends Command.Service<CreateExerciseType>()(
  "span/CreateExerciseType",
  { ...options(ExerciseTypeInput), invalidates: () => [ExerciseTypesTag] },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (input) => call(api.CreateExerciseType(input));
    }),
  );
}

export class UpdateExerciseType extends Command.Service<UpdateExerciseType>()(
  "span/UpdateExerciseType",
  {
    ...options({ ...ExerciseTypeInput.fields, id: Schema.String }),
    // A rename shows on workouts too
    invalidates: () => [ExerciseTypesTag, WorkoutsTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return (input) => call(api.UpdateExerciseType(input));
    }),
  );
}

export class DeleteExerciseType extends Command.Service<DeleteExerciseType>()(
  "span/DeleteExerciseType",
  { ...options({ id: Schema.String }), invalidates: () => [ExerciseTypesTag] },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ id }) => call(api.DeleteExerciseType({ id }));
    }),
  );
}

export const UserAction = Schema.Union([
  Schema.TaggedStruct("SetRole", {
    role: Schema.Literals(["admin", "user"]),
  }),
  Schema.TaggedStruct("Ban", { reason: Schema.String }),
  Schema.TaggedStruct("Unban", {}),
  Schema.TaggedStruct("RevokeSessions", {}),
]);
export type UserAction = typeof UserAction.Type;

/** One of the admin's actions on a user's account. */
export class ManageUser extends Command.Service<ManageUser>()(
  "span/ManageUser",
  {
    ...options({ userId: Schema.String, action: UserAction }),
    invalidates: () => [UsersTag],
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api;
      return ({ userId, action }) => {
        switch (action._tag) {
          case "SetRole":
            return call(api.SetUserRole({ userId, role: action.role }));
          case "Ban":
            return call(api.BanUser({ userId, reason: action.reason }));
          case "Unban":
            return call(api.UnbanUser({ userId }));
          case "RevokeSessions":
            return call(api.RevokeUserSessions({ userId }));
        }
      };
    }),
  );
}
