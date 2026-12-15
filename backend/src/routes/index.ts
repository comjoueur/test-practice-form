import { Hono } from "hono";
import { FormController } from "../controllers/form.controller";
import { ReportController } from "../controllers/report.controller";
import type { AppEnv } from "../types";

/** Maps URLs to controller actions. */
export const routes = new Hono<AppEnv>();

routes.get("/health", (c) => c.json({ status: "ok" }));

routes.get("/form", FormController.show);
routes.get("/addresses", FormController.addresses);
routes.get("/similar-requests", FormController.similarRequests);
routes.post("/reports", ReportController.create);
