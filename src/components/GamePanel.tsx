'use client'

import { type GameState, type Difficulty, difficultyConfig } from '@/lib/game-store'
import type { Color, Piece } from '@/lib/chess-rules'
import { getPieceName } from '@/lib/chess-rules'

interface GamePanelProps {
  state: GameState
  onNewGame: (playerColor: Color, difficulty: Difficulty) => void
  onUndo: () => void
  onEnterReview: () => void
  onExitReview: () => void
  onReviewGoTo: (index: number) => void
  onAnalyze: () => void
  isAnalyzing: boolean
}

const statusText = (state: GameState): string => {
  if (state.status === 'red_wins') return '红方获胜'
  if (state.status === 'black_wins') return '黑方获胜'
  if (state.status === 'draw') return '和棋'
  if (state.isThinking) return 'AI 思考中...'
  if (state.inCheck && state.turn === state.playerColor) return '你被将军了！'
  if (state.inCheck) return 'AI 被将军'
  if (state.turn === state.playerColor) return '轮到你走棋'
  return '等待 AI...'
}

const statusStyle = (state: GameState): string => {
  if (state.status === 'red_wins') return 'text-red-600'
  if (state.status === 'black_wins') return 'text-gray-800'
  if (state.inCheck && state.turn === state.playerColor) return 'text-red-600 animate-pulse'
  if (state.inCheck) return 'text-orange-600'
  if (state.isThinking) return 'text-blue-600'
  return 'text-gray-800'
}

// score 是引擎视角（当前走棋方优势为正），moveColor 是走这步棋的颜色
// 走完后轮到对方，所以 score 是对方视角，需要翻转才是 moveColor 的视角
const scoreLabel = (score: number | undefined, moveColor: Color): string => {
  if (score === undefined) return ''
  // score 是走完后当前走棋方（即对手）的评估，翻转成走棋方视角
  const s = -score
  const side = moveColor === 'red' ? '红' : '黑'
  const opponent = moveColor === 'red' ? '黑' : '红'
  if (s > 9000) return `${side}必胜`
  if (s < -9000) return `${opponent}必胜`
  if (s > 300) return `${side}大优`
  if (s > 100) return `${side}小优`
  if (s < -300) return `${opponent}大优`
  if (s < -100) return `${opponent}小优`
  return '均势'
}

const scoreBadge = (score: number | undefined, moveColor: Color, playerColor: Color): string => {
  if (score === undefined) return 'bg-gray-200 text-gray-700'
  const s = -score // 翻转成走棋方视角
  const absS = Math.abs(s)
  if (absS < 100) return 'bg-gray-200 text-gray-700'
  // 对玩家有利=绿，对玩家不利=红
  const favorPlayer = (s > 0 && moveColor === playerColor) || (s < 0 && moveColor !== playerColor)
  return favorPlayer ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
}

const CapturedPieces = ({ pieces, label }: { pieces: Piece[]; label: string }) => {
  if (pieces.length === 0) return null
  return (
    <div className="flex items-center gap-1 flex-wrap">
      <span className="text-gray-400 text-xs mr-1">{label}:</span>
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`text-sm font-bold ${p.color === 'red' ? 'text-red-600' : 'text-gray-800'}`}
        >
          {getPieceName(p)}
        </span>
      ))}
    </div>
  )
}

export const GamePanel = ({
  state, onNewGame, onUndo, onEnterReview, onExitReview, onReviewGoTo, onAnalyze, isAnalyzing,
}: GamePanelProps) => {
  return (
    <div className="w-80 h-full flex flex-col gap-4 text-sm">
      {/* 状态 */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className={`text-lg font-bold mb-1 ${statusStyle(state)}`}>
          {statusText(state)}
        </div>
        <div className="text-gray-500 text-xs">
          难度: {difficultyConfig[state.difficulty].label} |
          你执: {state.playerColor === 'red' ? '红方(先手)' : '黑方(后手)'} |
          第 {Math.floor(state.moveHistory.length / 2) + 1} 回合
        </div>
      </div>

      {/* 被吃棋子 */}
      {(state.capturedPieces.red.length > 0 || state.capturedPieces.black.length > 0) && (
        <div className="bg-white rounded-lg shadow p-3 space-y-1">
          <CapturedPieces pieces={state.capturedPieces.red} label="红方损失" />
          <CapturedPieces pieces={state.capturedPieces.black} label="黑方损失" />
        </div>
      )}

      {/* 控制按钮 */}
      <div className="bg-white rounded-lg shadow p-4 flex flex-col gap-2">
        {state.mode === 'play' ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(difficultyConfig) as Difficulty[]).map(d => (
                <button
                  key={d}
                  onClick={() => onNewGame(state.playerColor, d)}
                  className={`px-3 py-2 rounded border text-xs transition-colors ${
                    d === state.difficulty
                      ? 'bg-amber-100 border-amber-400 font-bold text-amber-900'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
                  }`}
                >
                  新局 · {difficultyConfig[d].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button
                onClick={() => onNewGame('red', state.difficulty)}
                className="px-3 py-2 bg-red-50 hover:bg-red-100 rounded border border-red-300 text-red-800 transition-colors"
              >
                执红先行
              </button>
              <button
                onClick={() => onNewGame('black', state.difficulty)}
                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded border border-gray-400 text-gray-800 transition-colors"
              >
                执黑后行
              </button>
            </div>
            {state.moveHistory.length > 0 && (
              <div className="flex gap-2 mt-2">
                <button
                  onClick={onUndo}
                  disabled={state.isThinking || state.moveHistory.length < 2}
                  className="flex-1 px-3 py-2 bg-orange-50 hover:bg-orange-100 rounded border border-orange-300 text-orange-800 disabled:opacity-30 transition-colors"
                >
                  悔棋
                </button>
                <button
                  onClick={onEnterReview}
                  className="flex-1 px-3 py-2 bg-blue-50 hover:bg-blue-100 rounded border border-blue-300 text-blue-800 transition-colors"
                >
                  进入复盘
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <button
              onClick={onExitReview}
              className="px-3 py-2 bg-amber-100 hover:bg-amber-200 rounded border border-amber-400 text-amber-900 font-medium transition-colors"
            >
              退出复盘
            </button>
            <div className="flex gap-2">
              <button
                onClick={() => onReviewGoTo(-1)}
                disabled={state.currentMoveIndex < 0}
                className="px-2 py-2 bg-gray-100 hover:bg-gray-200 rounded border border-gray-400 text-gray-800 disabled:opacity-30 transition-colors"
                title="回到开局"
              >
                ⏮
              </button>
              <button
                onClick={() => onReviewGoTo(state.currentMoveIndex - 1)}
                disabled={state.currentMoveIndex < 0}
                className="flex-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded border border-gray-400 text-gray-800 disabled:opacity-30 transition-colors"
              >
                ← 上一步
              </button>
              <button
                onClick={() => onReviewGoTo(state.currentMoveIndex + 1)}
                disabled={state.currentMoveIndex >= state.moveHistory.length - 1}
                className="flex-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded border border-gray-400 text-gray-800 disabled:opacity-30 transition-colors"
              >
                下一步 →
              </button>
              <button
                onClick={() => onReviewGoTo(state.moveHistory.length - 1)}
                disabled={state.currentMoveIndex >= state.moveHistory.length - 1}
                className="px-2 py-2 bg-gray-100 hover:bg-gray-200 rounded border border-gray-400 text-gray-800 disabled:opacity-30 transition-colors"
                title="跳到最后"
              >
                ⏭
              </button>
            </div>
            <button
              onClick={onAnalyze}
              disabled={isAnalyzing}
              className="px-3 py-2 bg-purple-100 hover:bg-purple-200 rounded border border-purple-400 text-purple-900 disabled:opacity-50 transition-colors"
            >
              {isAnalyzing ? '分析中...' : '分析每步棋'}
            </button>
          </>
        )}
      </div>

      {/* 走棋记录 */}
      <div className="bg-white rounded-lg shadow p-4 flex-1 overflow-hidden flex flex-col min-h-0">
        <div className="font-bold mb-2 shrink-0 text-gray-900">棋谱记录</div>
        <div className="flex-1 overflow-y-auto space-y-1 min-h-0">
          {state.moveHistory.length === 0 ? (
            <div className="text-gray-500">暂无走棋记录</div>
          ) : (
            state.moveHistory.map((record, i) => {
              const isActive = state.mode === 'review' && i === state.currentMoveIndex
              const isPlayer = record.piece.color === state.playerColor

              return (
                <div
                  key={i}
                  onClick={() => state.mode === 'review' && onReviewGoTo(i)}
                  className={`flex items-center gap-2 px-2 py-1 rounded text-xs transition-colors ${
                    isActive ? 'bg-blue-100 border border-blue-300' :
                    state.mode === 'review' ? 'hover:bg-gray-50 cursor-pointer' : ''
                  }`}
                >
                  <span className="text-gray-400 w-6 shrink-0">{i + 1}.</span>
                  <span className={`${isPlayer ? 'text-red-600' : 'text-gray-800'}`}>
                    {record.notation}
                  </span>
                  {record.captured && (
                    <span className="text-orange-500 text-xs">
                      吃{getPieceName(record.captured)}
                    </span>
                  )}
                  {record.score !== undefined && (
                    <span className={`ml-auto px-1.5 py-0.5 rounded text-xs shrink-0 ${scoreBadge(record.score, record.piece.color, state.playerColor)}`}>
                      {scoreLabel(record.score, record.piece.color)}
                    </span>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
