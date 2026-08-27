import { store } from "@/lib/store";
import { clearAllAlertTimers } from "@/lib/alertLifecycle";
import { resetDevConfig } from "@/lib/devConfig";

export async function POST() {
  clearAllAlertTimers();
  store.clearStore();
  const config = resetDevConfig();

  return Response.json(
    {
      success: true,
      message: "Store cleared and dev configuration reset.",
      config,
    },
    { status: 200 },
  );
}
