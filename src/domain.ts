import { Schema } from "effect";

export const ExerciseMeasurement = Schema.Literals(["reps", "time"]);
export type ExerciseMeasurement = typeof ExerciseMeasurement.Type;

export const WorkoutSet = Schema.Union([
  Schema.Struct({ reps: Schema.Number }),
  Schema.Struct({ seconds: Schema.Number }),
]);
export type WorkoutSet = typeof WorkoutSet.Type;

export const ExerciseType = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  measurement: ExerciseMeasurement,
});
export type ExerciseType = typeof ExerciseType.Type;

export const AdminExerciseType = Schema.Struct({
  ...ExerciseType.fields,
  usage: Schema.Number,
});
export type AdminExerciseType = typeof AdminExerciseType.Type;

export const Workout = Schema.Struct({
  id: Schema.String,
  userId: Schema.String,
  notes: Schema.NullOr(Schema.String),
  date: Schema.Date,
  tags: Schema.NullOr(Schema.Array(Schema.String)),
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type Workout = typeof Workout.Type;

export const Exercise = Schema.Struct({
  id: Schema.String,
  targetReps: Schema.NullOr(Schema.Number),
  targetSeconds: Schema.NullOr(Schema.Number),
  weight: Schema.Number,
  notes: Schema.NullOr(Schema.String),
  sets: Schema.Array(WorkoutSet),
  workoutId: Schema.String,
  exerciseTypeId: Schema.String,
  exerciseType: ExerciseType,
});
export type Exercise = typeof Exercise.Type;

export const WorkoutWithExercises = Schema.Struct({
  ...Workout.fields,
  exercises: Schema.Array(Exercise),
});
export type WorkoutWithExercises = typeof WorkoutWithExercises.Type;

/** Workouts keyed by their `yyyy-MM-dd` day. */
export const WorkoutsByDate = Schema.Record(
  Schema.String,
  Schema.Array(Workout),
);
export type WorkoutsByDate = typeof WorkoutsByDate.Type;

export const WorkoutsPage = Schema.Struct({
  workouts: Schema.Array(WorkoutWithExercises),
  nextCursor: Schema.NullOr(Schema.String),
});
export type WorkoutsPage = typeof WorkoutsPage.Type;

const Notes = Schema.String.check(Schema.isMaxLength(1000));

export const WorkoutInputExercise = Schema.Struct({
  exerciseTypeId: Schema.String,
  weight: Schema.String,
  // Reps or seconds, depending on the exercise type's measurement
  target: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
  notes: Notes,
  sets: Schema.Array(
    Schema.Struct({
      value: Schema.Number.check(Schema.isGreaterThanOrEqualTo(0)),
    }),
  ),
});
export type WorkoutInputExercise = typeof WorkoutInputExercise.Type;

export const WorkoutInput = Schema.Struct({
  datetime: Schema.String,
  notes: Notes,
  tags: Schema.Array(Schema.String),
  exercises: Schema.Array(WorkoutInputExercise),
});
export type WorkoutInput = typeof WorkoutInput.Type;

export const ProgressionPoint = Schema.Struct({
  date: Schema.String,
  maxWeight: Schema.Number,
  totalVolume: Schema.Number,
  totalReps: Schema.Number,
  longestSet: Schema.Number,
  totalSeconds: Schema.Number,
  sets: Schema.Number,
});
export type ProgressionPoint = typeof ProgressionPoint.Type;

export const ExerciseProgression = Schema.Struct({
  exerciseTypeId: Schema.String,
  exerciseTypeName: Schema.String,
  measurement: ExerciseMeasurement,
  data: Schema.Array(ProgressionPoint),
});
export type ExerciseProgression = typeof ExerciseProgression.Type;

export const ExerciseTypeInput = Schema.Struct({
  name: Schema.Trim.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
  measurement: ExerciseMeasurement,
});

export const User = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  image: Schema.NullOr(Schema.String),
  role: Schema.NullOr(Schema.String),
});
export type User = typeof User.Type;

export const AdminUser = Schema.Struct({
  ...User.fields,
  banned: Schema.Boolean,
  banReason: Schema.NullOr(Schema.String),
});
export type AdminUser = typeof AdminUser.Type;

export const AdminUsersPage = Schema.Struct({
  users: Schema.Array(AdminUser),
  total: Schema.Number,
});
export type AdminUsersPage = typeof AdminUsersPage.Type;

export const USERS_PAGE_SIZE = 25;

export class ApiError extends Schema.TaggedError<ApiError>()("ApiError", {
  message: Schema.String,
}) {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  {},
) {}
