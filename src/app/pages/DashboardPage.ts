import { Head } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Schema } from "effect";
import { Heatmap } from "../components/Heatmap";

export const DashboardPage = Html.component({
  name: "DashboardPage",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  head: () => [Head.title("Dashboard")],
  view: (h) => Heatmap(h, { key: "heatmap" }),
});
