import { NextResponse } from 'next/server';
import type { HealthResponse } from '@/lib/contract';

export async function GET() {
  const payload: HealthResponse = {
    ok: true,
    service: 'safeher-web',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(payload, { status: 200 });
}
