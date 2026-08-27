import { jsonSuccess } from "@/api/common/response";
import type { RouteHandler } from "@/api/common/types";

export const handleGetHealth: RouteHandler = async () => {
  return jsonSuccess({
    status: "healthy",
    service: "ai-guardian-backend",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
  });
};
