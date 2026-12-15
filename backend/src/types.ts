export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  /** Origin of the upstream service the form is based on. */
  LA311_ORIGIN: string;
  /** Request type whose questions the form shows. */
  LA311_CASE_TYPE: string;
}

export type AppEnv = { Bindings: Env };
