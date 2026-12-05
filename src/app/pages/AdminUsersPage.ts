import { Command, Component, Head, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Dialog, Menu, ToastProvider } from "@effect/ui-kit";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import {
  Ban,
  EllipsisVertical,
  LogOut,
  Shield,
  ShieldOff,
  Undo,
} from "lucide";
import { ManageUser, UserAction } from "~/commands";
import { AdminUser, USERS_PAGE_SIZE } from "~/domain";
import { isAdmin } from "~/lib/utils";
import { GetAdminUsers } from "~/queries";
import {
  badge,
  button,
  dialogBackdrop,
  dialogDescription,
  dialogFooter,
  dialogHeader,
  dialogPopup,
  dialogPortal,
  dialogTitle,
  dialogViewport,
  Icon,
  input,
  label,
  menuItem,
  menuPopup,
  pageGrid,
  popoverReset,
  Spinner,
  textarea,
} from "~/ui";
import { toast } from "../toast";

const MenuMessage = UiSchema.TaggedEnum({
  RequestedOpenMenu: {},
  RequestedCloseMenu: {},
  Picked: { value: Schema.String },
  RequestedOpenBan: {},
  RequestedCloseBan: {},
  ChangedBanReason: { reason: Schema.String },
  SubmittedBan: {},
  Succeeded: { action: UserAction },
  Failed: { message: Schema.String },
});

const successMessage = (name: string, action: UserAction) => {
  switch (action._tag) {
    case "SetRole":
      return action.role === "admin"
        ? `${name} is now an admin`
        : `${name} is no longer an admin`;
    case "Ban":
      return `Banned ${name}`;
    case "Unban":
      return `Unbanned ${name}`;
    case "RevokeSessions":
      return `Signed ${name} out everywhere`;
  }
};

const manage = (userId: string, action: UserAction) =>
  ManageUser.make({ userId, action }).pipe(
    Command.match({
      onSuccess: () => MenuMessage.Succeeded({ action }),
      onFailure: ({ message }) => MenuMessage.Failed({ message }),
    }),
  );

/** An admin's actions on someone's account. */
const UserMenu = Html.component({
  name: "UserMenu",
  props: Schema.Struct({ user: AdminUser, isSelf: Schema.Boolean }),
  model: Schema.Struct({
    menu: Schema.Boolean,
    banning: Schema.Boolean,
    banReason: Schema.String,
  }),
  message: MenuMessage,
}).make({
  init: () => ({ menu: false, banning: false, banReason: "" }),
  update: {
    RequestedOpenMenu: ($) => $.evolve({ menu: true }),
    RequestedCloseMenu: ($) => $.evolve({ menu: false }),
    Picked: ($, { value }) => {
      const { user, isSelf } = $.props;
      const closed = $.evolve({ menu: false });
      // Admins can't lock themselves out
      if (isSelf && value !== "unban") return closed;
      switch (value) {
        case "role":
          return closed.run(
            manage(user.id, {
              _tag: "SetRole",
              role: isAdmin(user) ? "user" : "admin",
            }),
          );
        case "unban":
          return closed.run(manage(user.id, { _tag: "Unban" }));
        case "ban":
          return closed.evolve({ banning: true });
        case "revoke":
          return closed.run(manage(user.id, { _tag: "RevokeSessions" }));
        default:
          return closed;
      }
    },
    RequestedOpenBan: ($) => $.evolve({ banning: true }),
    RequestedCloseBan: ($) => $.evolve({ banning: false, banReason: "" }),
    ChangedBanReason: ($, { reason }) => $.evolve({ banReason: reason }),
    SubmittedBan: ($) =>
      $.run(manage($.props.user.id, { _tag: "Ban", reason: $.model.banReason })),
    Succeeded: ($, { action }) => {
      const toasted = $.send(
        ToastProvider,
        toast(successMessage($.props.user.name, action)),
      );
      return action._tag === "Ban"
        ? toasted.evolve({ banning: false, banReason: "" })
        : toasted;
    },
    Failed: ($, { message }) => $.send(ToastProvider, toast(message, "error")),
  },
  view: (h, model) => {
    const { user, isSelf } = h.props;
    const admin = isAdmin(user);
    const pending = h.isRunning(ManageUser);
    const reasonId = h.id("ban-reason");
    const items = [
      { value: "role", label: admin ? "Remove admin" : "Make admin", disabled: isSelf },
      user.banned
        ? { value: "unban", label: "Unban" }
        : { value: "ban", label: "Ban", disabled: isSelf },
      { value: "revoke", label: "Sign out everywhere", disabled: isSelf },
    ];
    const icons = {
      role: admin ? ShieldOff : Shield,
      unban: Undo,
      ban: Ban,
      revoke: LogOut,
    } as const;

    return h.div.class("contents").children(
      Menu(h, {
        props: { open: model.menu, align: "end", items },
        onEmit: {
          RequestedOpen: () => MenuMessage.RequestedOpenMenu(),
          RequestedClose: () => MenuMessage.RequestedCloseMenu(),
          Picked: ({ value }) => MenuMessage.Picked({ value }),
          Highlighted: () => undefined,
          RequestedQuery: () => undefined,
          Settled: () => undefined,
        },
        view: (menu) =>
          h.div.children(
            menu
              .trigger({
                element: h.button
                  .attrs({ type: "button", "aria-label": `Manage ${user.name}` })
                  .class(button({ variant: "ghost", size: "icon" }))
                  .disabled(pending),
              })
              .children(Icon(h, EllipsisVertical)),
            menu.positioner(h.div.class(popoverReset)).children(
              menu.popup(h.div.class(menuPopup)).children(
                items.map((item) =>
                  menu
                    .item({ element: h.div.class(menuItem), value: item.value })
                    .children(
                      Icon(h, icons[item.value as keyof typeof icons]),
                      item.label,
                    ),
                ),
              ),
            ),
          ),
      }),
      Dialog(h, {
        props: { open: model.banning },
        onEmit: {
          RequestedOpen: () => MenuMessage.RequestedOpenBan(),
          RequestedClose: () => MenuMessage.RequestedCloseBan(),
          Settled: () => undefined,
        },
        view: (dialog) =>
          h.div.class("contents").children(dialog.portal(h.dialog.class(dialogPortal))?.children(
            dialog.backdrop(h.div.class(dialogBackdrop)),
            dialog.viewport(h.div.class(dialogViewport)).children(
              dialog.popup(h.div.class(dialogPopup)).children(
                h.form
                  .class("flex flex-col gap-4")
                  .on("submit", MenuMessage.SubmittedBan())
                  .children(
                    h.div.class(dialogHeader).children(
                      dialog.title(h.h2.class(dialogTitle)).children(`Ban ${user.name}?`),
                      dialog
                        .description(h.p.class(dialogDescription))
                        .children(
                          "They'll be signed out everywhere and won't be able to sign back in until unbanned.",
                        ),
                    ),
                    h.div.class("flex flex-col gap-2").children(
                      h.label.attr("for", reasonId).class(label).children("Reason (optional)"),
                      h.textarea
                        .id(reasonId)
                        .class(textarea)
                        .value(model.banReason)
                        .on("input", ({ value }) =>
                          MenuMessage.ChangedBanReason({ reason: value }),
                        ),
                    ),
                    h.div.class(dialogFooter).children(
                      h.button
                        .attr("type", "submit")
                        .class(button({ variant: "destructive" }))
                        .disabled(pending)
                        .children(pending ? Spinner(h) : "Ban"),
                    ),
                  ),
              ),
            ),
          )),
      }),
    );
  },
}).pipe(Component.provide(ManageUser.layer));

const Message = UiSchema.TaggedEnum({
  ChangedSearch: { search: Schema.String },
  ChangedPage: { page: Schema.Number },
});

export const AdminUsersPage = Html.component({
  name: "AdminUsersPage",
  props: Schema.Struct({ currentUserId: Schema.String }),
  model: Schema.Struct({ search: Schema.String, page: Schema.Number }),
  message: Message,
  queries: {
    users: {
      query: GetAdminUsers,
      debounce: "300 millis",
      args: ({ model }) => ({ page: model.page, search: model.search.trim() }),
    },
  },
}).make({
  init: () => ({ search: "", page: 0 }),
  update: {
    ChangedSearch: ($, { search }) => $.evolve({ search, page: 0 }),
    ChangedPage: ($, { page }) => $.evolve({ page }),
  },
  head: () => [Head.title("Users")],
  view: (h, model) => {
    const result = h.queries.users;
    const data = AsyncResult.isSuccess(result) ? result.value : undefined;
    const users = data?.users ?? [];
    const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / USERS_PAGE_SIZE));
    const loading = AsyncResult.isInitial(result) || result.waiting;
    const row = "bg-background p-4 md:px-6";

    return h.div.class(pageGrid).children(
      h.div.key("header").class(row, "flex flex-col gap-4").children(
        h.h1.class("text-xl font-semibold").children("Users"),
        h.input
          .attrs({
            type: "search",
            placeholder: "Search by name or email...",
            "aria-label": "Search users",
          })
          .class(input)
          .value(model.search)
          .on("input", ({ value }) => Message.ChangedSearch({ search: value })),
      ),
      loading &&
        h.div.key("loading").class(row, "flex justify-center").children(Spinner(h)),
      AsyncResult.isFailure(result) &&
        h.div
          .key("error")
          .class(row, "text-destructive")
          .children("Couldn't load users."),
      users.map((user) =>
        h.div
          .key(user.id)
          .class(row, "flex flex-row items-center justify-between gap-4")
          .children(
            h.div.class("flex min-w-0 flex-row items-center gap-3").children(
              user.image
                ? h.img
                    .attrs({ src: user.image, alt: "", referrerpolicy: "no-referrer" })
                    .class("size-8 shrink-0 rounded-full")
                : h.div.class("bg-muted size-8 shrink-0 rounded-full"),
              h.div.class("flex min-w-0 flex-col").children(
                h.span.class("truncate font-medium").children(user.name),
                h.span.class("text-muted-foreground truncate text-sm").children(user.email),
              ),
            ),
            h.div.class("flex flex-row items-center gap-2").children(
              isAdmin(user) && h.span.class(badge()).children("Admin"),
              user.banned &&
                h.span.class(badge({ variant: "destructive" })).children("Banned"),
              UserMenu(h, {
                key: `menu-${user.id}`,
                props: { user, isSelf: user.id === h.props.currentUserId },
              }),
            ),
          ),
      ),
      AsyncResult.isSuccess(result) &&
        users.length === 0 &&
        h.div
          .key("empty")
          .class(row, "text-muted-foreground text-center")
          .children("No users found"),
      pageCount > 1 &&
        h.div
          .key("pages")
          .class(row, "flex flex-row items-center justify-between")
          .children(
            h.button
              .attr("type", "button")
              .class(button({ variant: "outline" }))
              .disabled(model.page === 0)
              .on("click", Message.ChangedPage({ page: model.page - 1 }))
              .children("Previous"),
            h.span
              .class("text-muted-foreground text-sm")
              .children(`Page ${model.page + 1} of ${pageCount}`),
            h.button
              .attr("type", "button")
              .class(button({ variant: "outline" }))
              .disabled(model.page + 1 >= pageCount)
              .on("click", Message.ChangedPage({ page: model.page + 1 }))
              .children("Next"),
          ),
    );
  },
});
