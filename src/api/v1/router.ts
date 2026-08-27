import { handleError, notFound, badRequest } from "@/api/common/response";
import type { ApiHandlerContext, RouteHandler } from "@/api/common/types";

import { handleGetHealth } from "./health/route";
import { handlePostEvent } from "./events/route";
import { handlePostInterventionResponse } from "./interventions/route";
import {
  handleGetAlerts,
  handleGetAlertDetail,
  handleGetAlertsStream,
  handleGetAlertsPoll,
  handlePostAlertAcknowledge,
  handlePostAlertResolve,
  handlePostAlertCall,
  handlePostAlertContactCaregiver,
} from "./alerts/route";
import { handlePostGatewayEvents } from "./gateway/route";
import {
  handleGetMedications,
  handlePostMedication,
  handlePatchMedication,
  handlePostMedicationDose,
} from "./medications/route";

interface RouteDefinition {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  pattern: RegExp;
  paramNames: string[];
  handler: RouteHandler;
}

const routes: RouteDefinition[] = [
  // Health
  {
    method: "GET",
    pattern: /^\/api\/v1\/health\/?$/,
    paramNames: [],
    handler: handleGetHealth,
  },

  // Events Ingestion
  {
    method: "POST",
    pattern: /^\/api\/v1\/events\/?$/,
    paramNames: [],
    handler: handlePostEvent,
  },

  // Interventions Response
  {
    method: "POST",
    pattern: /^\/api\/v1\/interventions\/([^/]+)\/response\/?$/,
    paramNames: ["id"],
    handler: handlePostInterventionResponse,
  },

  // Alerts - List
  {
    method: "GET",
    pattern: /^\/api\/v1\/alerts\/?$/,
    paramNames: [],
    handler: handleGetAlerts,
  },

  // Alerts - Realtime SSE Stream
  {
    method: "GET",
    pattern: /^\/api\/v1\/alerts\/stream\/?$/,
    paramNames: [],
    handler: handleGetAlertsStream,
  },

  // Alerts - Delta Polling
  {
    method: "GET",
    pattern: /^\/api\/v1\/alerts\/poll\/?$/,
    paramNames: [],
    handler: handleGetAlertsPoll,
  },

  // Alerts - Detail
  {
    method: "GET",
    pattern: /^\/api\/v1\/alerts\/([^/]+)\/?$/,
    paramNames: ["id"],
    handler: handleGetAlertDetail,
  },

  // Alerts - Acknowledge
  {
    method: "POST",
    pattern: /^\/api\/v1\/alerts\/([^/]+)\/acknowledge\/?$/,
    paramNames: ["id"],
    handler: handlePostAlertAcknowledge,
  },

  // Alerts - Resolve
  {
    method: "POST",
    pattern: /^\/api\/v1\/alerts\/([^/]+)\/resolve\/?$/,
    paramNames: ["id"],
    handler: handlePostAlertResolve,
  },

  // Alerts - Call Patient Action
  {
    method: "POST",
    pattern: /^\/api\/v1\/alerts\/([^/]+)\/call\/?$/,
    paramNames: ["id"],
    handler: handlePostAlertCall,
  },

  // Alerts - Contact Caregiver Action
  {
    method: "POST",
    pattern: /^\/api\/v1\/alerts\/([^/]+)\/contact-caregiver\/?$/,
    paramNames: ["id"],
    handler: handlePostAlertContactCaregiver,
  },

  // Gateway Ingestion (/api/v1/gateway/events and /api/v1/gateway/packets)
  {
    method: "POST",
    pattern: /^\/api\/v1\/gateway\/(?:events|packets)\/?$/,
    paramNames: [],
    handler: handlePostGatewayEvents,
  },

  // Medications - List & Recent Doses
  {
    method: "GET",
    pattern: /^\/api\/v1\/medications\/?$/,
    paramNames: [],
    handler: handleGetMedications,
  },

  // Medications - Create Schedule
  {
    method: "POST",
    pattern: /^\/api\/v1\/medications\/?$/,
    paramNames: [],
    handler: handlePostMedication,
  },

  // Medications - Dose Response Logging (placed before :id patch so /:id/dose matches first)
  {
    method: "POST",
    pattern: /^\/api\/v1\/medications\/([^/]+)\/dose\/?$/,
    paramNames: ["id"],
    handler: handlePostMedicationDose,
  },

  // Medications - Patch / Update Schedule
  {
    method: "PATCH",
    pattern: /^\/api\/v1\/medications\/([^/]+)\/?$/,
    paramNames: ["id"],
    handler: handlePatchMedication,
  },
];

/**
 * Main dispatcher for all /api/v1/** requests.
 */
export async function handleV1ApiRequest(
  request: Request,
  env?: unknown,
  ctx?: unknown
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    let matchedPattern = false;

    for (const route of routes) {
      const match = pathname.match(route.pattern);
      if (match) {
        matchedPattern = true;
        if (route.method === method) {
          const params: Record<string, string> = {};
          route.paramNames.forEach((name, index) => {
            const val = match[index + 1];
            if (val !== undefined) {
              params[name] = decodeURIComponent(val);
            }
          });

          const context: ApiHandlerContext = {
            params,
            searchParams: url.searchParams,
            request,
            env,
            ctx,
          };

          return await route.handler(request, context);
        }
      }
    }

    if (matchedPattern) {
      return badRequest(`Method ${method} not allowed on ${pathname}`);
    }

    return notFound(`API endpoint not found: ${pathname}`);
  } catch (error) {
    return handleError(error);
  }
}
