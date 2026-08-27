import { acknowledgeAlert } from "@/lib/alertLifecycle";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  const params = await context.params;
  const body = await request.json().catch(() => ({}));
  const responderId = body.responder_id || "cg_ravi_01";

  const updated = acknowledgeAlert(params.id, responderId);
  if (!updated) {
    return Response.json({ error: `Alert '${params.id}' not found` }, { status: 404 });
  }

  return Response.json(updated, { status: 200 });
}
