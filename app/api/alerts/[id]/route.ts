import { store } from "@/lib/store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  const params = await context.params;
  const alert = store.getAlert(params.id);

  if (!alert) {
    return Response.json({ error: `Alert '${params.id}' not found` }, { status: 404 });
  }

  return Response.json(alert, { status: 200 });
}
