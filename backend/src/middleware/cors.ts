import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";

/** Allows browser calls only from the origins listed in ALLOWED_ORIGINS. */
export const corsMiddleware: MiddlewareHandler<AppEnv> = (c, next) => {
  const allowed = c.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim());
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type"],
    maxAge: 86400,
  })(c, next);
};
