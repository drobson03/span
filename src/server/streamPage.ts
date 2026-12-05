import { Exit, Scope, Stream } from "effect";
import { HttpServerResponse } from "effect/http";
import type { HtmlServer } from "effect/ui/html";

type Rendered = HtmlServer.Rendered<unknown>;

/**
 * Responds with a page rendered with `stream`. The document up to the state
 * goes at once, and the queries that missed the render's budget follow, each
 * as it settles (`page.late`), before the closing tags. The client hydrates
 * straight away, and the streamed entries fill in its cache instead of
 * fetching.
 *
 * `scope` holds the request's services: when the page streams, the response
 * closes it once sent, and `streaming` says so. Otherwise it's the caller's
 * to close.
 */
export const streamPage = (options: {
  readonly page: Rendered;
  /** The document up to and including the state, and the entry script. */
  readonly start: string;
  /** The closing tags. */
  readonly end: string;
  readonly status: number;
  readonly scope: Scope.Closeable;
}): {
  readonly streaming: boolean;
  readonly response: HttpServerResponse.HttpServerResponse;
} => {
  const { page, start, end, status, scope } = options;
  const respond = { status, contentType: "text/html" } as const;
  if (page.late === undefined || page.state["~streaming"] === undefined) {
    return {
      streaming: false,
      response: HttpServerResponse.text(start + end, respond),
    };
  }
  return {
    streaming: true,
    response: HttpServerResponse.stream(
      Stream.make(start).pipe(
        Stream.concat(page.late),
        Stream.concat(Stream.make(end)),
        Stream.encodeText,
        Stream.ensuring(Scope.close(scope, Exit.void)),
      ),
      respond,
    ),
  };
};
