import { store } from "@/lib/store";
import { startAlertLifecycle } from "@/lib/alertLifecycle";

export async function GET() {
  const alerts = store.getAllAlerts();
  return Response.json(alerts, { status: 200 });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const alert = store.createAlert(body);
    startAlertLifecycle(alert.alert_id);
    return Response.json(alert, { status: 201 });
  } catch (error) {
    return Response.json(
      {
        error: "Failed to create alert",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 400 },
    );
  }
}
