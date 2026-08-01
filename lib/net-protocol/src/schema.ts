// ---------------------------------------------------------------------------
// Client -> Server message validation.
// ---------------------------------------------------------------------------
// Every inbound message from a browser is untrusted, so the server validates it
// with zod before acting. Sizes/arrays are capped here (a second line of
// defense alongside the socket's maxPayload) so a malformed or hostile client
// can never push oversized or malformed payloads into the session.
// ---------------------------------------------------------------------------

import { z } from "zod/v4";
import { MAX_CELLS_PER_MESSAGE, MAX_NAME_LEN } from "./constants";

const finite = z.number().finite();

/** [x, y, z, value] tuple. */
const cell = z.tuple([finite, finite, finite, finite]);

export const ClientMessageSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("hello"), name: z.string().max(MAX_NAME_LEN).optional() }),
  z.object({
    t: z.literal("xform"),
    p: z.tuple([finite, finite, finite]),
    r: z.tuple([finite, finite]),
    m: z.string().max(16),
  }),
  z.object({ t: z.literal("edit"), c: z.array(cell).max(MAX_CELLS_PER_MESSAGE) }),
  z.object({ t: z.literal("clear") }),
  z.object({ t: z.literal("ping") }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;
