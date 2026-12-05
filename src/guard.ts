import type { User } from "~/domain";
import { isAdmin } from "~/lib/utils";
import { AdminRoutes, AppRoute } from "~/routes";

/**
 * Where a visitor may be: signed-out visitors only see the login page, and
 * only admins see the admin pages. The Worker answers a redirect to it, and
 * the app replaces the URL with it on client-side navigation.
 */
export const guard = (route: AppRoute, user: User | null): AppRoute => {
  if (user === null) {
    return route._tag === "Login" ? route : AppRoute.Login();
  }
  if (route._tag === "Login") return AppRoute.Dashboard();
  if (AdminRoutes.has(route._tag) && !isAdmin(user)) {
    return AppRoute.Dashboard();
  }
  if (route._tag === "Admin") return AppRoute.AdminExercises();
  return route;
};
