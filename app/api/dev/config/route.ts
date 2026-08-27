import { getDevConfig, setDevConfig } from "@/lib/devConfig";

export async function GET() {
  return Response.json(getDevConfig(), { status: 200 });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const updated = setDevConfig(body);
    return Response.json(updated, { status: 200 });
  } catch (error) {
    return Response.json(
      {
        error: "Failed to update dev config",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 400 },
    );
  }
}
