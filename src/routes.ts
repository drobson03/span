import { Route } from "@effect/ui";
import { Schema } from "effect";

export const AppRoute = Route.union({
  Login: Route.make("/login"),
  Dashboard: Route.make("/"),
  Workouts: Route.make("/workouts"),
  NewWorkout: Route.make("/workouts/new"),
  EditWorkout: Route.make("/workouts/edit/:id", {
    params: { id: Schema.String },
  }),
  Calendar: Route.make("/calendar"),
  // A month as `yyyy-MM`
  CalendarMonth: Route.make("/calendar/:month", {
    params: { month: Schema.String },
  }),
  Analytics: Route.make("/analytics"),
  Admin: Route.make("/admin"),
  AdminExercises: Route.make("/admin/exercises"),
  AdminUsers: Route.make("/admin/users"),
  NotFound: Route.make("/*"),
});
export type AppRoute = typeof AppRoute.Type;

export const AdminRoutes = new Set<AppRoute["_tag"]>([
  "Admin",
  "AdminExercises",
  "AdminUsers",
]);
