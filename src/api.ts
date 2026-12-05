import { Context, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import {
  RpcClient,
  type RpcClientError,
  type RpcGroup,
  RpcSerialization,
} from "effect/rpc";
import { ApiError } from "~/domain";
import { SpanRpcs } from "~/rpc";

export type ApiClient = RpcClient.RpcClient<
  RpcGroup.Rpcs<typeof SpanRpcs>,
  RpcClientError.RpcClientError
>;

/**
 * The app's RPC client. The browser calls the Worker over HTTP; a server
 * render calls the handlers in-process, as the signed-in user.
 */
export class Api extends Context.Service<Api, ApiClient>()("span/Api") {}

/** The browser's client, over `POST /api/rpc`. */
export const ApiHttp = (origin: string) =>
  Layer.effect(Api, RpcClient.make(SpanRpcs)).pipe(
    Layer.provide(RpcClient.layerProtocolHttp({ url: `${origin}/api/rpc` })),
    Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]),
  );

const describe = (error: unknown) => {
  if (typeof error === "object" && error !== null) {
    if ("_tag" in error && error._tag === "Unauthorized") {
      return "You're signed out. Sign in again to continue.";
    }
    if ("message" in error && typeof error.message === "string") {
      return error.message;
    }
  }
  return "Something went wrong";
};

/** Folds every way a call can fail into the `ApiError` the UI shows. */
export const call = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.mapError(effect, (error) =>
    error instanceof ApiError ? error : new ApiError({ message: describe(error) }),
  );
