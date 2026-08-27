import { recordCallAction } from "@/lib/alertLifecycle";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  const params = await context.params;
  const updated = recordCallAction(params.id);

  if (!updated) {
    return Response.json({ error: `Alert '${params.id}' not found` }, { status: 404 });
  }

  return Response.json(
    {
      success: true,
      message: "Call to patient initiated",
      alert: updated,
    },
    { status: 200 },
  );
}
