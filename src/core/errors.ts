/**
 * An error that carries a HUD status code (e.g. `CAM_DENIED`). Services throw
 * these so the UI can show a precise, terse reason instead of a stack trace.
 */
export class HudError extends Error {
  constructor(
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'HudError';
  }
}

export const errorCode = (err: unknown, fallback: string): string =>
  err instanceof HudError ? err.code : fallback;
