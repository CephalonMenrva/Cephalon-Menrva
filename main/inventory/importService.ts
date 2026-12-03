// Manual inventory import (SPEC M3.2): plain inventory.json (senpai format)
// or AlecaFrame lastData.dat (AES-128-CBC, key/IV hardcoded by senpai).
// File reading is injected so this stays 100% covered; main.ts wires real fs.

import { createDecipheriv } from "node:crypto";
import { InventoryParseError, normalizeInventory, parseInventoryJson } from "./normalize";
import { deserializeInventory, type NormalizedInventory, type SerializedInventory } from "./types";

// senpai main.cpp lines 14-15 (lastData.dat "encryption").
const ALECA_KEY = Buffer.from([76, 69, 79, 45, 65, 76, 69, 67, 9, 69, 79, 45, 65, 76, 69, 67]);
const ALECA_IV = Buffer.from([49, 50, 70, 71, 66, 51, 54, 45, 76, 69, 51, 45, 113, 61, 57, 0]);

/** Decrypt AlecaFrame lastData.dat -> inventory JSON text. */
export function decryptLastData(data: Uint8Array): string {
  try {
    const decipher = createDecipheriv("aes-128-cbc", ALECA_KEY, ALECA_IV);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw new InventoryParseError("lastData.dat could not be decrypted (wrong format?)");
  }
}

export interface ImportOptions {
  fetchedAt: string;
  readFile: (path: string) => Promise<Uint8Array>;
}

/** Import either file kind by extension (.dat = Aleca, anything else = JSON). */
export async function importInventoryFile(
  filePath: string,
  opts: ImportOptions,
): Promise<NormalizedInventory> {
  let bytes: Uint8Array;
  try {
    bytes = await opts.readFile(filePath);
  } catch {
    throw new InventoryParseError(`cannot read ${filePath}`);
  }
  const text = filePath.toLowerCase().endsWith(".dat") ? decryptLastData(bytes) : utf8(bytes);
  const snapshot = asSnapshot(text);
  if (snapshot !== null) return { ...snapshot, rawPath: filePath };
  const raw = parseInventoryJson(text);
  return normalizeInventory(raw, { fetchedAt: opts.fetchedAt, rawPath: filePath });
}

/** Recognize this app's exported snapshot (Settings -> Export) so it re-imports. */
function asSnapshot(text: string): NormalizedInventory | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const o = value as Partial<SerializedInventory> | null;
  if (typeof o?.fetchedAt !== "string" || !Array.isArray(o.entries)) return null;
  try {
    return deserializeInventory(o as SerializedInventory);
  } catch {
    return null;
  }
}

function utf8(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("utf8");
}
