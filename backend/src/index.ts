import { Hono } from "hono";
import { UpstreamError } from "./clients/la311.client";
import { corsMiddleware } from "./middleware/cors";
import { routes } from "./routes";
import type { AppEnv } from "./types";
import { ApiView } from "./views/api.view";

const app = new Hono<AppEnv>();

app.use("/api/*", corsMiddleware);
app.route("/api", routes);

app.notFound((c) => c.json(ApiView.error("Not found."), 404));
app.onError((err, c) => {
  console.error(err);
  if (err instanceof UpstreamError) return c.json(ApiView.error("The upstream service is unavailable."), 502);
  return c.json(ApiView.error("Internal server error."), 500);
});

export default app;
