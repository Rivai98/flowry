/** Tracks asynchronous lookup ownership within one mounted screen context. */
export class ScanRequestGuard {
  private generation = 0;

  begin(): number {
    this.generation += 1;
    return this.generation;
  }

  invalidate(): void {
    this.generation += 1;
  }

  isCurrent(request: number): boolean {
    return request === this.generation;
  }
}

/** Clamp a proposed increment to whole available units. */
export function clampScanIncrement(current: number, available: number): number {
  const safeCurrent = Number.isFinite(current) ? Math.max(0, Math.trunc(current)) : 0;
  const safeAvailable = Number.isFinite(available) ? Math.max(0, Math.trunc(available)) : 0;
  return Math.min(safeCurrent + 1, safeAvailable);
}
