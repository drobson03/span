import { UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Combobox } from "@effect/ui-kit";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Check, Plus, X } from "lucide";
import { GetWorkoutTags } from "~/queries";
import { badge, Icon, menuItem, popoverReset, popup } from "~/ui";

const defaultTags = [
  { value: "push", label: "Push" },
  { value: "pull", label: "Pull" },
  { value: "legs", label: "Legs" },
  { value: "core", label: "Core" },
  { value: "upper", label: "Upper" },
  { value: "lower", label: "Lower" },
  { value: "full-body", label: "Full Body" },
  { value: "strength", label: "Strength" },
  { value: "endurance", label: "Endurance" },
  { value: "hypertrophy", label: "Hypertrophy" },
];

const slug = (text: string) => text.trim().toLowerCase().replace(/\s+/g, "-");

const Message = UiSchema.TaggedEnum({
  RequestedOpen: {},
  RequestedClose: {},
  RequestedSearch: { text: Schema.String },
  Picked: { tags: Schema.Array(Schema.String) },
  ClickedCreate: {},
});

export const TagsInputEvents = UiSchema.TaggedEnum({
  Changed: { tags: Schema.Array(Schema.String) },
});

/**
 * Picks any number of tags: the usual ones, the ones the user has used
 * before, and new ones typed into the search.
 */
export const TagsInput = Html.component({
  name: "TagsInput",
  props: Schema.Struct({ value: Schema.Array(Schema.String), id: Schema.String }),
  model: Schema.Struct({
    open: Schema.Boolean,
    search: Schema.String,
    created: Schema.Array(Schema.String),
  }),
  message: Message,
  events: TagsInputEvents,
  queries: { used: { query: GetWorkoutTags, args: () => ({}) } },
}).make({
  init: () => ({ open: false, search: "", created: [] }),
  update: {
    RequestedOpen: ($) => $.evolve({ open: true }),
    RequestedClose: ($) => $.evolve({ open: false, search: "" }),
    RequestedSearch: ($, { text }) => $.evolve({ search: text }),
    Picked: ($, { tags }) => $.emit(TagsInputEvents.Changed({ tags })),
    ClickedCreate: ($) => {
      const tag = slug($.model.search);
      if (tag === "") return $.model;
      return $.evolve({
        search: "",
        created: (created) => (created.includes(tag) ? created : [...created, tag]),
      }).emit(
        TagsInputEvents.Changed({
          tags: $.props.value.includes(tag) ? $.props.value : [...$.props.value, tag],
        }),
      );
    },
  },
  view: (h, model) => {
    const used = AsyncResult.isSuccess(h.queries.used) ? h.queries.used.value : [];
    const known = new Set(defaultTags.map((tag) => tag.value));
    const items = [...defaultTags];
    for (const tag of [...used, ...model.created, ...h.props.value]) {
      if (!known.has(tag)) {
        known.add(tag);
        items.push({ value: tag, label: tag });
      }
    }
    const search = model.search.trim();

    return Combobox(h, {
      props: {
        open: model.open,
        inputValue: model.search,
        items,
        value: h.props.value,
        multiple: true,
        id: h.props.id,
        sideOffset: 4,
        align: "start",
      },
      onEmit: {
        RequestedOpen: () => Message.RequestedOpen(),
        RequestedClose: () => Message.RequestedClose(),
        RequestedInputValue: ({ inputValue }) =>
          Message.RequestedSearch({ text: inputValue }),
        Picked: ({ value }) =>
          Message.Picked({
            tags: Array.isArray(value) ? value : typeof value === "string" ? [value] : [],
          }),
        Highlighted: () => undefined,
        Settled: () => undefined,
      },
      view: (combobox) =>
        h.div.class("contents").children(
          combobox
            .chips(
              h.div.class(
                "border-input dark:bg-input/30 focus-within:border-ring focus-within:ring-ring/50 flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border bg-transparent px-2 py-1 shadow-xs focus-within:ring-[3px]",
              ),
            )
            .children(
              combobox.selectedItems.map(({ value, label }) =>
                combobox
                  .chip({ element: h.div.class(badge({ variant: "secondary" }), "gap-1"), value })
                  .children(
                    label,
                    combobox
                      .chipRemove({
                        element: h.button
                          .attr("aria-label", `Remove ${label}`)
                          .class("hover:text-foreground cursor-pointer"),
                        value,
                      })
                      .children(Icon(h, X, "size-3")),
                  ),
              ),
              combobox.input(
                h.input
                  .attr("placeholder", "Search or create tag...")
                  .class(
                    "placeholder:text-muted-foreground min-w-24 flex-1 bg-transparent py-0.5 text-base outline-none md:text-sm",
                  ),
              ),
            ),
          combobox.positioner(h.div.class(popoverReset, "z-50")).children(
            combobox
              .popup(h.div.class(popup, "w-(--anchor-width) p-1"))
              .children(
                combobox.empty(h.div.class("p-1")).children(
                  search === ""
                    ? h.p
                        .class("text-muted-foreground py-4 text-center text-sm")
                        .children("No tags found.")
                    : h.button
                        .attr("type", "button")
                        .class(menuItem, "w-full cursor-pointer")
                        .on("click", Message.ClickedCreate())
                        .children(Icon(h, Plus), `Create new tag: ${search}`),
                ),
                combobox.list(h.div.class("max-h-64 overflow-y-auto")).children(
                  combobox.items.map(({ value, label }) =>
                    combobox
                      .item({ element: h.div.class(menuItem), value })
                      .children(
                        h.span.class("grow capitalize").children(label),
                        combobox
                          .itemIndicator({ element: h.span, value })
                          ?.children(Icon(h, Check, "size-4")),
                      ),
                  ),
                ),
              ),
          ),
        ),
    });
  },
});
