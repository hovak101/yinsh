import type { NextRequest } from 'next/server'

export async function POST(request: NextRequest) {
  const game_id = 58;
  return Response.json({ game_id })
}