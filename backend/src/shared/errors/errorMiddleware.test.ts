import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { errorMiddleware, requestContext } from "./errorMiddleware.js";

describe("error middleware", () => {
  it("reports Zod validation failures as a safe 400 response", async () => {
    const app = express();
    app.use(requestContext);
    app.get("/invalid", (_request, _response) => {
      z.object({ count: z.number() }).parse({ count: "not-a-number" });
    });
    app.use(errorMiddleware);

    const response = await request(app).get("/invalid");
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_REQUEST");
    expect(response.body.requestId).toBeTypeOf("string");
  });

  it.each(["production", "development"])("keeps unexpected %s failures understandable", async (environment) => {
    const app = express();
    app.use(requestContext);
    app.get("/failure", () => { throw new Error("provider diagnostic"); });
    app.use(errorMiddleware);

    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = environment;
    const response = await request(app).get("/failure");
    process.env.NODE_ENV = previousEnvironment;

    expect(response.status).toBe(500);
    expect(response.body.message).toBe("We couldn’t complete that action. Please try again. If it keeps happening, contact support.");
  });
});
