import { AsyncLocalStorage } from "node:async_hooks";

/** Lets nested generation services cancel CLI work when their HTTP client leaves. */
export const llmRequestContext = new AsyncLocalStorage<AbortSignal>();
