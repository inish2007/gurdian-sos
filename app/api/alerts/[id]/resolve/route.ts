import { resolveAlert } from "@/lib/alertLifecycle";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  const params = await context.params;
  const body = await request.json().catch(() => ({}));
  const responderId = body.responder_id || "cg_ravi_01";
  const resolutionNote = body.resolution_note || "Patient verified safe and attended to.";

  const updated = resolveAlert(params.id, responderId, resolutionNote);
  if (!updated) {
    return Response.json({ error: `Alert '${params.id}' not found` }, { status: 404 });
  }

  return Response.json(updated, { status: 200 });
}
