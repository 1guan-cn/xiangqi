'use client'

import { useReducer, useCallback, useEffect, useState } from 'react'
import { ChessBoard } from '@/components/ChessBoard'
import { GamePanel } from '@/components/GamePanel'
import {
  gameReducer, createInitialState, getCurrentFen,
  type Difficulty,
} from '@/lib/game-store'
import { uciToMove } from '@/lib/chess-rules'
import type { Color } from '@/lib/chess-rules'

export default function Home() {
  const [state, dispatch] = useReducer(gameReducer, null, () => createInitialState('red', 'medium'))
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  // 请求 AI 走棋
  const requestAiMove = useCallback(async (fen: string, depth: number) => {
    dispatch({ type: 'SET_THINKING', thinking: true })

    try {
      const res = await fetch('/api/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bestmove', fen, depth }),
      })

      if (!res.ok) throw new Error('Engine request failed')

      const data = await res.json()
      const { from, to } = uciToMove(data.bestMove)

      dispatch({
        type: 'AI_MOVE',
        move: { from, to },
        score: data.score,
      })
    } catch (err) {
      console.error('AI move error:', err)
      dispatch({ type: 'SET_THINKING', thinking: false })
    }
  }, [])

  // 当轮到 AI 时自动请求走棋
  useEffect(() => {
    if (
      state.status === 'playing' &&
      state.mode === 'play' &&
      state.turn !== state.playerColor &&
      !state.isThinking
    ) {
      const fen = getCurrentFen(state)
      const depth = (
        { easy: 2, medium: 8, hard: 15, master: 22 } as Record<Difficulty, number>
      )[state.difficulty]

      requestAiMove(fen, depth)
    }
  }, [state.turn, state.status, state.mode, state.playerColor, state.isThinking, state.difficulty, requestAiMove, state])

  // 棋盘点击
  const handleCellClick = useCallback((pos: { row: number; col: number }) => {
    if (state.mode !== 'play' || state.status !== 'playing') return
    if (state.turn !== state.playerColor) return
    if (state.isThinking) return

    const clickedPiece = state.board[pos.row][pos.col]

    if (state.selectedPos) {
      // 已选中棋子：尝试走棋或换选
      if (clickedPiece && clickedPiece.color === state.playerColor) {
        dispatch({ type: 'SELECT_PIECE', pos })
      } else {
        dispatch({ type: 'MOVE_PIECE', to: pos })
      }
    } else {
      // 未选中：选择己方棋子
      if (clickedPiece && clickedPiece.color === state.playerColor) {
        dispatch({ type: 'SELECT_PIECE', pos })
      }
    }
  }, [state.mode, state.status, state.turn, state.playerColor, state.isThinking, state.selectedPos, state.board])

  // 分析每步棋
  const handleAnalyze = useCallback(async () => {
    if (state.moveHistory.length === 0) return
    setIsAnalyzing(true)

    try {
      for (let i = 0; i < state.moveHistory.length; i++) {
        const record = state.moveHistory[i]
        if (record.score !== undefined) continue

        const res = await fetch('/api/engine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'evaluate', fen: record.fen, depth: 15 }),
        })

        if (res.ok) {
          const data = await res.json()
          // 引擎返回的 score 是 fen 中走棋方的视角
          // record.piece.color 是刚走完的人，fen 中走棋方是对手
          // 统一转为红方视角：如果 fen 中走棋方是红方，score 就是红方视角；否则取反
          const nextColor = record.piece.color === 'red' ? 'black' : 'red'
          const redScore = nextColor === 'red' ? data.score : -data.score
          dispatch({
            type: 'UPDATE_MOVE_SCORE',
            index: i,
            score: redScore,
            bestMove: data.bestMove,
          })
        }
      }
    } catch (err) {
      console.error('Analysis error:', err)
    } finally {
      setIsAnalyzing(false)
    }
  }, [state.moveHistory])

  return (
    <main className="h-screen flex items-center justify-center bg-gradient-to-br from-amber-50 to-orange-50 overflow-hidden">
      <div className="flex gap-6 items-stretch">
        <div className="bg-white rounded-xl shadow-lg p-3">
          <ChessBoard
            board={state.board}
            selectedPos={state.selectedPos}
            legalMoves={state.legalMoves}
            lastMove={state.lastMove}
            playerColor={state.playerColor}
            inCheck={state.inCheck}
            status={state.status}
            turn={state.turn}
            onCellClick={handleCellClick}
          />
        </div>

        <div className="h-[644px]">
        <GamePanel
          state={state}
          onNewGame={(color: Color, difficulty: Difficulty) =>
            dispatch({ type: 'NEW_GAME', playerColor: color, difficulty })
          }
          onUndo={() => dispatch({ type: 'UNDO' })}
          onEnterReview={() => dispatch({ type: 'ENTER_REVIEW' })}
          onExitReview={() => dispatch({ type: 'EXIT_REVIEW' })}
          onReviewGoTo={(index: number) => dispatch({ type: 'REVIEW_GO_TO', index })}
          onAnalyze={handleAnalyze}
          isAnalyzing={isAnalyzing}
        />
        </div>
      </div>
    </main>
  )
}
