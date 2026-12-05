import { Command, Head, UiSchema } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { Effect, Schema } from "effect";
import { MoveUpRight } from "lucide";
import { button, card, cardContent, cardHeader, cardTitle, Icon, Spinner } from "~/ui";

const LoginMessage = UiSchema.TaggedEnum({
  ClickedSignIn: {},
  FailedSignIn: { message: Schema.String },
});

/**
 * Starts Better Auth's Google sign-in, the way its client does: the server
 * answers with Google's consent URL, and the browser goes there.
 */
const SignInWithGoogle = Command.make("auth/SignInWithGoogle", {}, () =>
  Effect.tryPromise(async () => {
    const response = await fetch("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "google", callbackURL: "/" }),
    });
    const body = (await response.json()) as { url?: string; message?: string };
    if (!response.ok || !body.url) {
      throw new Error(body.message ?? "Couldn't start signing in");
    }
    window.location.href = body.url;
    // Keep the button busy while the browser leaves the page.
    return await new Promise<never>(() => {});
  }).pipe(
    Effect.catch((error) =>
      Effect.succeed(
        LoginMessage.FailedSignIn({
          message:
            error.cause instanceof Error ? error.cause.message : "Couldn't start signing in",
        }),
      ),
    ),
  ),
);

const GoogleIcon = <M>(h: Html.H<M>) =>
  h.svg
    .attrs({
      viewBox: "0 0 256 262",
      xmlns: "http://www.w3.org/2000/svg",
      preserveAspectRatio: "xMidYMid",
      "aria-hidden": "true",
    })
    .children(
      h.path.attrs({
        d: "M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622 38.755 30.023 2.685.268c24.659-22.774 38.875-56.282 38.875-96.027",
        fill: "#4285F4",
      }),
      h.path.attrs({
        d: "M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055-34.523 0-63.824-22.773-74.269-54.25l-1.531.13-40.298 31.187-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1",
        fill: "#34A853",
      }),
      h.path.attrs({
        d: "M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82 0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602l42.356-32.782",
        fill: "#FBBC05",
      }),
      h.path.attrs({
        d: "M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0 79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251",
        fill: "#EB4335",
      }),
    );

export const LoginPage = Html.component({
  name: "LoginPage",
  model: Schema.Struct({ error: Schema.NullOr(Schema.String) }),
  message: LoginMessage,
}).make({
  init: () => ({ error: null }),
  update: {
    ClickedSignIn: ($) => $.evolve({ error: null }).run(SignInWithGoogle.make()),
    FailedSignIn: ($, { message }) => $.evolve({ error: message }),
  },
  head: () => [Head.title("Login")],
  view: (h, model) =>
    h.div
      .class(
        "flex h-full min-h-screen w-full flex-col items-center justify-center p-4",
      )
      .children(
        h.div.class(card, "w-full max-w-sm gap-2").children(
          h.div.class(cardHeader).children(
            h.div
              .class(cardTitle, "flex w-full items-center justify-center gap-x-1")
              .children(
                Icon(h, MoveUpRight, "size-10"),
                h.h1.class("text-2xl font-semibold").children("Span"),
              ),
          ),
          h.div.class(cardContent, "flex flex-col gap-2").children(
            h.button
              .attr("type", "button")
              .class(button({ variant: "outline" }), "w-full")
              .disabled(h.isRunning(SignInWithGoogle))
              .on("click", LoginMessage.ClickedSignIn())
              .children(
                "Login with Google",
                h.isRunning(SignInWithGoogle) ? Spinner(h) : GoogleIcon(h),
              ),
            model.error !== null &&
              h.p
                .attr("role", "alert")
                .class("text-destructive text-center text-sm")
                .children(model.error),
          ),
        ),
      ),
});
