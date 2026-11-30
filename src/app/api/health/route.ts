import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/db/index";
import { getHealthMetricsFromDb } from "@/db/repository";

export async function GET() {
  try {
    const [dbHealth, metrics] = await Promise.all([
      checkDatabaseHealth(),
      getHealthMetricsFromDb(),
    ]);

    return NextResponse.json({
      status: "healthy",
      service: "NexusAdmin",
      timestamp: new Date().toISOString(),
      database: dbHealth,
      metrics,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "unhealthy",
        service: "NexusAdmin",
        timestamp: new Date().toISOString(),
        error: err instanceof Error ? err.message : "Database unavailable",
      },
      { status: 503 }
    );
  }
}
