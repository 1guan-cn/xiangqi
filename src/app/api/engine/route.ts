import { NextRequest, NextResponse } from 'next/server'
import { getBestMove, evaluatePosition } from '@/lib/engine-manager'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, fen, depth } = body

    if (!fen) {
      return NextResponse.json({ error: 'Missing fen' }, { status: 400 })
    }

    switch (action) {
      case 'bestmove': {
        const result = await getBestMove(fen, depth || 10)
        return NextResponse.json(result)
      }

      case 'evaluate': {
        const result = await evaluatePosition(fen, depth || 15)
        return NextResponse.json(result)
      }

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
  } catch (error) {
    console.error('[Engine API Error]', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
