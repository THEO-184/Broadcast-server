import type { RawData } from "ws";
import { z } from "zod";

// Frames larger than this are rejected by ws itself (close code 1009).
export const MAX_PAYLOAD_BYTES = 16 * 1024;
export const MAX_TEXT_LENGTH = 2000;

// Client -> server
export const clientMessageSchema = z.strictObject({
  type: z.literal("message"),
  text: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
});

// Server -> client
const serverMessageSchema = z.strictObject({
  type: z.literal("message"),
  from: z.string(),
  text: z.string(),
  ts: z.number().int(),
});

const serverErrorSchema = z.strictObject({
  type: z.literal("error"),
  message: z.string(),
});

export const serverEnvelopeSchema = z.discriminatedUnion("type", [
  serverMessageSchema,
  serverErrorSchema,
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ServerEnvelope = z.infer<typeof serverEnvelopeSchema>;

export type DecodeResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

function rawDataToString(data: RawData): string {
  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }

  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }

  return Buffer.from(data).toString("utf8");
}

// Never throws: every failure becomes { ok: false, reason }.
function decodeWith<T>(
  schema: z.ZodType<T>,
  data: RawData,
  isBinary: boolean,
): DecodeResult<T> {
  if (isBinary) {
    return { ok: false, reason: "Binary frames are not supported." };
  }

  let json: unknown;

  try {
    json = JSON.parse(rawDataToString(data));
  } catch {
    return { ok: false, reason: "Frame is not valid JSON." };
  }

  const result = schema.safeParse(json);

  if (!result.success) {
    return { ok: false, reason: "Message does not match the protocol." };
  }

  return { ok: true, value: result.data };
}

export function decodeClientMessage(
  data: RawData,
  isBinary: boolean,
): DecodeResult<ClientMessage> {
  return decodeWith(clientMessageSchema, data, isBinary);
}

export function decodeServerEnvelope(
  data: RawData,
  isBinary: boolean,
): DecodeResult<ServerEnvelope> {
  return decodeWith(serverEnvelopeSchema, data, isBinary);
}

export function encode(value: ClientMessage | ServerEnvelope): string {
  return JSON.stringify(value);
}
