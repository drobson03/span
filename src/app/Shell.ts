import { Layer, Schema } from "effect";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Calendar,
  ChartBar,
  ChevronRight,
  Dumbbell,
  House,
  type IconNode,
  List,
  MoveUpRight,
  PanelLeft,
  Plus,
  Users,
} from "lucide";
import { User } from "~/domain";
import { guard } from "~/guard";
import { cn, isAdmin } from "~/lib/utils";
import { QueriesLive } from "~/queries";
import { AppRoute } from "~/routes";
import { button, Icon, Separator } from "~/ui";
import { LoadRoute } from "./loaders";
import { Prefetch } from "./prefetch";
import { RoutePage } from "./RoutePage";

const ShellMessage = UiSchema.TaggedEnum({
  ClickedToggleSidebar: {},
  ClickedToggleMobileNav: {},
  ClickedNavLink: {},
  RequestedRoute: { route: AppRoute },
  LoadedRoute: { route: AppRoute },
});

const ShellDef = Html.component({
  name: "Shell",
  props: Schema.Struct({ route: AppRoute, user: User }),
  model: Schema.Struct({
    collapsed: Schema.Boolean,
    mobileOpen: Schema.Boolean,
    // The route whose page is showing, and the one loading to replace it
    shown: AppRoute,
    next: Schema.NullOr(AppRoute),
  }),
  message: ShellMessage,
});

interface NavItem {
  readonly title: string;
  readonly route: AppRoute;
  readonly icon: IconNode;
  readonly active: (route: AppRoute) => boolean;
}

const navItems: ReadonlyArray<NavItem> = [
  {
    title: "Dashboard",
    route: AppRoute.Dashboard(),
    icon: House,
    active: (route) => route._tag === "Dashboard",
  },
  {
    title: "Workouts",
    route: AppRoute.Workouts(),
    icon: Dumbbell,
    active: (route) =>
      route._tag === "Workouts" ||
      route._tag === "NewWorkout" ||
      route._tag === "EditWorkout",
  },
  {
    title: "Calendar",
    route: AppRoute.Calendar(),
    icon: Calendar,
    active: (route) =>
      route._tag === "Calendar" || route._tag === "CalendarMonth",
  },
  {
    title: "Analytics",
    route: AppRoute.Analytics(),
    icon: ChartBar,
    active: (route) => route._tag === "Analytics",
  },
];

const adminNavItems: ReadonlyArray<NavItem> = [
  {
    title: "Exercises",
    route: AppRoute.AdminExercises(),
    icon: List,
    active: (route) => route._tag === "AdminExercises",
  },
  {
    title: "Users",
    route: AppRoute.AdminUsers(),
    icon: Users,
    active: (route) => route._tag === "AdminUsers",
  },
];

const menuButton =
  "flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-hidden ring-sidebar-ring transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>svg]:size-4 [&>svg]:shrink-0";

const NavMenu = ShellDef.fragment((h, items: ReadonlyArray<NavItem>) =>
  h.ul.class("flex w-full min-w-0 flex-col gap-1").children(
    items.map((item) =>
      h.li.key(item.title).children(
        h.a
          .attr("href", AppRoute.print(item.route))
          .attr("data-active", String(item.active(h.props.route)))
          .attr("aria-current", item.active(h.props.route) ? "page" : undefined)
          .class(menuButton)
          .on("click", ShellMessage.ClickedNavLink())
          .children(Icon(h, item.icon), h.span(item.title)),
      ),
    ),
  ),
);

const Sidebar = ShellDef.fragment((h) =>
  h.div.class("flex h-full w-full flex-col").children(
    h.div.class("flex flex-col gap-2 p-2").children(
      h.a
        .attr("href", AppRoute.print(AppRoute.Dashboard()))
        .class(menuButton, "p-1.5")
        .on("click", ShellMessage.ClickedNavLink())
        .children(
          Icon(h, MoveUpRight, "!size-5"),
          h.span.class("text-base font-semibold").children("Span"),
        ),
    ),
    h.div.class("flex min-h-0 flex-1 flex-col gap-2 overflow-auto").children(
      h.div.class("relative flex w-full min-w-0 flex-col gap-2 p-2").children(
        h.a
          .attr("href", AppRoute.print(AppRoute.NewWorkout()))
          .class(
            menuButton,
            "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground min-w-8 duration-200 ease-linear",
          )
          .on("click", ShellMessage.ClickedNavLink())
          .children(Icon(h, Plus), h.span("New Workout")),
        NavMenu(h, navItems),
      ),
      isAdmin(h.props.user) &&
        h.div.class("relative flex w-full min-w-0 flex-col p-2").children(
          h.div
            .class(
              "text-sidebar-foreground/70 flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium",
            )
            .children("Admin"),
          NavMenu(h, adminNavItems),
        ),
    ),
  ),
);

interface Crumb {
  readonly title: string;
  readonly route?: AppRoute;
}

const crumbs = (route: AppRoute): ReadonlyArray<Crumb> =>
  AppRoute.match(route, {
    Login: () => [],
    Dashboard: () => [{ title: "Dashboard" }],
    Workouts: () => [{ title: "Workouts" }],
    NewWorkout: () => [
      { title: "Workouts", route: AppRoute.Workouts() },
      { title: "New" },
    ],
    EditWorkout: () => [
      { title: "Workouts", route: AppRoute.Workouts() },
      { title: "Edit" },
    ],
    Calendar: () => [{ title: "Calendar" }],
    CalendarMonth: () => [{ title: "Calendar" }],
    Analytics: () => [{ title: "Analytics" }],
    Admin: () => [{ title: "Admin" }],
    AdminExercises: () => [
      { title: "Admin", route: AppRoute.Admin() },
      { title: "Exercises" },
    ],
    AdminUsers: () => [
      { title: "Admin", route: AppRoute.Admin() },
      { title: "Users" },
    ],
    NotFound: () => [{ title: "Not found" }],
  });

const Breadcrumbs = ShellDef.fragment((h, route: AppRoute) => {
  const items = crumbs(route);
  return h.nav.attr("aria-label", "breadcrumb").children(
    h.ol
      .class(
        "text-muted-foreground flex flex-wrap items-center gap-1.5 text-sm break-words sm:gap-2.5",
      )
      .children(
        items.flatMap((crumb, i) => {
          const last = i === items.length - 1;
          const item = h.li
            .key(`crumb-${i}`)
            .class("inline-flex items-center gap-1.5")
            .children(
              last || crumb.route === undefined
                ? h.span
                    .attr("aria-current", "page")
                    .class("text-foreground font-medium")
                    .children(crumb.title)
                : h.a
                    .attr("href", AppRoute.print(crumb.route))
                    .class("hover:text-foreground transition-colors")
                    .children(crumb.title),
            );
          return last
            ? [item]
            : [
                item,
                h.li
                  .key(`separator-${i}`)
                  .attrs({ role: "presentation", "aria-hidden": "true" })
                  .class("[&>svg]:size-3.5")
                  .children(Icon(h, ChevronRight)),
              ];
        }),
      ),
  );
});

export const Shell = ShellDef.make({
  init: ($) => ({
    collapsed: false,
    mobileOpen: false,
    shown: $.props.route,
    next: null,
  }),

  update: {
    ClickedToggleSidebar: ($) => $.evolve({ collapsed: !$.model.collapsed }),
    ClickedToggleMobileNav: ($) =>
      $.evolve({ mobileOpen: !$.model.mobileOpen }),
    ClickedNavLink: ($) => $.evolve({ mobileOpen: false }),
    RequestedRoute: ($, { route }) => {
      // The App redirects a route the user can't see
      if (guard(route, $.props.user)._tag !== route._tag) return $.model;
      if (AppRoute.print(route) === AppRoute.print($.model.shown)) {
        return $.evolve({ next: () => null });
      }
      return $.evolve({ next: () => route }).run(
        LoadRoute.make({ route }).pipe(
          Command.as(ShellMessage.LoadedRoute({ route })),
        ),
      );
    },
    // Only the latest navigation shows; one it superseded is dropped
    LoadedRoute: ($, { route }) =>
      $.model.next === null ||
      AppRoute.print($.model.next) !== AppRoute.print(route)
        ? $.model
        : $.evolve({ shown: () => route, next: () => null }),
  },

  // The page and breadcrumbs follow `shown`, the sidebar follows the URL, so a
  // click shows at once while the current page stays until the next one loads.
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.next ?? model.shown, (route) =>
      ShellMessage.RequestedRoute({ route }),
    ),
    // Scroll and focus wait for the page to show
    model.next !== null && Router.unsettled,
  ],

  view: (h, model) =>
    h.div.class("bg-sidebar flex min-h-svh w-full").children(
      // Desktop: a column beside the page, collapsed off-canvas
      h.aside
        .class(
          "text-sidebar-foreground hidden shrink-0 transition-[width] duration-200 ease-linear md:block",
          model.collapsed ? "w-0 overflow-hidden" : "w-64",
        )
        .children(
          h.div
            .class(
              "fixed inset-y-0 left-0 z-10 flex h-svh w-64 p-2 transition-[left] duration-200 ease-linear",
              model.collapsed && "-left-64",
            )
            .children(Sidebar(h)),
        ),
      // Mobile: a sheet over the page
      model.mobileOpen &&
        h.div.class("fixed inset-0 z-50 md:hidden").children(
          h.div
            .class("absolute inset-0 bg-black/50")
            .on("click", ShellMessage.ClickedToggleMobileNav()),
          h.div
            .class(
              "bg-sidebar text-sidebar-foreground absolute inset-y-0 left-0 flex w-72 p-2 shadow-lg",
            )
            .children(Sidebar(h)),
        ),
      h.main
        .class(
          "bg-background relative flex w-full min-w-0 flex-1 flex-col border md:m-2 md:rounded-xl",
          model.collapsed ? "md:ml-2" : "md:ml-0",
        )
        .children(
          h.header
            .class(
              "flex h-16 shrink-0 items-center gap-2 rounded-t-xl border-b px-4",
            )
            .children(
              h.button
                .attrs({ type: "button", "aria-label": "Toggle sidebar" })
                .class(
                  cn(button({ variant: "ghost", size: "icon-sm" }), "-ml-1 md:hidden"),
                )
                .on("click", ShellMessage.ClickedToggleMobileNav())
                .children(Icon(h, PanelLeft)),
              h.button
                .attrs({ type: "button", "aria-label": "Toggle sidebar" })
                .class(
                  cn(
                    button({ variant: "ghost", size: "icon-sm" }),
                    "-ml-1 hidden md:inline-flex",
                  ),
                )
                .on("click", ShellMessage.ClickedToggleSidebar())
                .children(Icon(h, PanelLeft)),
              Separator(h, "vertical").class("mr-2 h-4"),
              Breadcrumbs(h, model.shown),
            ),
          h.div.class("flex grow flex-col gap-4 p-4").children(
            RoutePage(h, {
              key: "page",
              props: { route: model.shown, userId: h.props.user.id },
            }),
            Prefetch(h, { key: "prefetch", props: { userId: h.props.user.id } }),
          ),
        ),
    ),
}).pipe(
  Component.provide(LoadRoute.layer.pipe(Layer.provideMerge(QueriesLive))),
);
