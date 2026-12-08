import { catalogApi } from "../catalog/api";
import type { ExactCodeResolution } from "../catalog/api";
import { prepareScanCode } from "./keyboardWedge";

export type CatalogScanOutcome =
  | { status: "invalid"; reason: "empty" | "tooLong" | "controlCharacter" }
  | ExactCodeResolution;

export async function resolveCatalogScan(token: string, rawCode: string): Promise<CatalogScanOutcome> {
  const decision = prepareScanCode(rawCode);
  if (decision.type === "invalid") return { status: "invalid", reason: decision.reason };
  return catalogApi.resolveCode(token, decision.code);
}
