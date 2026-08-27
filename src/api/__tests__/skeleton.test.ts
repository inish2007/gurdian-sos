import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";

import {
  jsonSuccess,
  jsonError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  internalError,
  StatusCodeMap,
  ApiError,
  handleError,
} from "../common/response";
import { parseJsonBody, parseSearchParams } from "../common/validation";
import { handleV1ApiRequest } from "../v1/router";

describe("AI Guardian Backend Skeleton & Utilities", () => {
  it("generates correct success responses { ok: true, data }", async () => {
    const res = jsonSuccess({ foo: "bar" });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "application/json");

    const body = await res.json();
    assert.deepEqual(body, {
      ok: true,
      data: { foo: "bar" },
    });
  });

  it("generates standard error responses with mapped status codes", async () => {
    // 400
    const res400 = badRequest("Invalid input", { field: "email" });
    assert.equal(res400.status, 400);
    const body400 = await res400.json();
    assert.deepEqual(body400, {
      ok: false,
      error: {
        code: "BAD_REQUEST",
        message: "Invalid input",
        details: { field: "email" },
      },
    });

    // 401
    const res401 = unauthorized();
    assert.equal(res401.status, 401);
    assert.equal((await res401.json()).error.code, "UNAUTHORIZED");

    // 403
    const res403 = forbidden();
    assert.equal(res403.status, 403);
    assert.equal((await res403.json()).error.code, "FORBIDDEN");

    // 404
    const res404 = notFound();
    assert.equal(res404.status, 404);
    assert.equal((await res404.json()).error.code, "NOT_FOUND");

    // 409
    const res409 = conflict("State conflict", { current: "RESOLVED" });
    assert.equal(res409.status, 409);
    assert.equal((await res409.json()).error.code, "CONFLICT");

    // 500
    const res500 = internalError();
    assert.equal(res500.status, 500);
    assert.equal((await res500.json()).error.code, "INTERNAL_ERROR");
  });

  it("handles ApiError class throwing", async () => {
    const err = new ApiError("STATE_CONFLICT", "Alert is already resolved", 409, { alertId: "alt_1" });
    const res = handleError(err);
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.deepEqual(body, {
      ok: false,
      error: {
        code: "STATE_CONFLICT",
        message: "Alert is already resolved",
        details: { alertId: "alt_1" },
      },
    });
  });

  it("validates request JSON bodies with Zod", async () => {
    const schema = z.object({
      userId: z.string(),
      heartRate: z.number().min(30).max(250),
    });

    // Valid
    const validReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ userId: "usr_1", heartRate: 85 }),
    });
    const validResult = await parseJsonBody(validReq, schema);
    assert.equal(validResult.success, true);
    if (validResult.success) {
      assert.equal(validResult.data.heartRate, 85);
    }

    // Invalid payload
    const invalidReq = new Request("http://localhost/test", {
      method: "POST",
      body: JSON.stringify({ userId: "usr_1", heartRate: 500 }),
    });
    const invalidResult = await parseJsonBody(invalidReq, schema);
    assert.equal(invalidResult.success, false);
    if (!invalidResult.success) {
      assert.equal(invalidResult.response.status, 400);
      const errBody = await invalidResult.response.json();
      assert.equal(errBody.ok, false);
      assert.equal(errBody.error.code, "VALIDATION_ERROR");
    }
  });

  it("handles GET /api/v1/health correctly", async () => {
    const req = new Request("http://localhost/api/v1/health", { method: "GET" });
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.status, "healthy");
    assert.equal(body.data.service, "ai-guardian-backend");
    assert.equal(body.data.version, "1.0.0");
    assert.ok(body.data.timestamp);
  });

  it("returns 404 for unknown v1 endpoints", async () => {
    const req = new Request("http://localhost/api/v1/unknown-route", { method: "GET" });
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 404);

    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "NOT_FOUND");
  });

  it("returns 400 for method mismatch on existing routes", async () => {
    const req = new Request("http://localhost/api/v1/health", { method: "POST" });
    const res = await handleV1ApiRequest(req);
    assert.equal(res.status, 400);

    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "BAD_REQUEST");
  });
});
