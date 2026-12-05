import { Component } from "@effect/ui";
import type { AppRoute } from "~/routes";

/*
 * Each page loads with its own chunk on first visit. Nothing else may import
 * the page modules statically, or the bundler folds them back into this one.
 */

export const DashboardPage = Component.lazy("DashboardPage", () =>
  import("./pages/DashboardPage").then((m) => m.DashboardPage),
);

export const WorkoutsPage = Component.lazy("WorkoutsPage", () =>
  import("./pages/WorkoutsPage").then((m) => m.WorkoutsPage),
);

export const NewWorkoutPage = Component.lazy("NewWorkoutPage", () =>
  import("./pages/WorkoutFormPage").then((m) => m.NewWorkoutPage),
);

export const EditWorkoutPage = Component.lazy("EditWorkoutPage", () =>
  import("./pages/WorkoutFormPage").then((m) => m.EditWorkoutPage),
);

export const CalendarPage = Component.lazy("CalendarPage", () =>
  import("./pages/CalendarPage").then((m) => m.CalendarPage),
);

export const AnalyticsPage = Component.lazy("AnalyticsPage", () =>
  import("./pages/AnalyticsPage").then((m) => m.AnalyticsPage),
);

export const AdminExercisesPage = Component.lazy("AdminExercisesPage", () =>
  import("./pages/AdminExercisesPage").then((m) => m.AdminExercisesPage),
);

export const AdminUsersPage = Component.lazy("AdminUsersPage", () =>
  import("./pages/AdminUsersPage").then((m) => m.AdminUsersPage),
);

interface Loadable {
  readonly preload: () => Promise<void>;
}

/** Each route's page, and the module it's in, which the build maps to its chunks. */
const byRoute: Partial<
  Record<AppRoute["_tag"], { readonly page: Loadable; readonly module: string }>
> = {
  Dashboard: { page: DashboardPage, module: "src/app/pages/DashboardPage.ts" },
  Workouts: { page: WorkoutsPage, module: "src/app/pages/WorkoutsPage.ts" },
  NewWorkout: { page: NewWorkoutPage, module: "src/app/pages/WorkoutFormPage.ts" },
  EditWorkout: { page: EditWorkoutPage, module: "src/app/pages/WorkoutFormPage.ts" },
  Calendar: { page: CalendarPage, module: "src/app/pages/CalendarPage.ts" },
  CalendarMonth: { page: CalendarPage, module: "src/app/pages/CalendarPage.ts" },
  Analytics: { page: AnalyticsPage, module: "src/app/pages/AnalyticsPage.ts" },
  AdminExercises: {
    page: AdminExercisesPage,
    module: "src/app/pages/AdminExercisesPage.ts",
  },
  AdminUsers: { page: AdminUsersPage, module: "src/app/pages/AdminUsersPage.ts" },
};

/** The source module of the page a route shows, for the server's `modulepreload`s. */
export const pageModule = (route: AppRoute): string | undefined =>
  byRoute[route._tag]?.module;

const loaded = new Set<string>();

/** Whether the page a route shows has loaded, or the route shows none. */
export const isPageLoaded = (route: AppRoute): boolean => {
  const entry = byRoute[route._tag];
  return entry === undefined || loaded.has(entry.module);
};

/**
 * Loads the page a route shows: before hydrating, so the server's markup is
 * adopted instead of swapped for the loading fallback, and on link intent.
 * Never rejects.
 */
export const preloadPage = (route: AppRoute): Promise<void> => {
  const entry = byRoute[route._tag];
  if (entry === undefined) return Promise.resolve();
  return entry.page.preload().then(() => {
    loaded.add(entry.module);
  });
};
