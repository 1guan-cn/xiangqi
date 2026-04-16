'use client'

import { useRef, useEffect, useCallback, useState } from 'react'
import type { Board, Position, Move, Color, Piece, GameStatus } from '@/lib/chess-rules'
import { getPieceName, findKing } from '@/lib/chess-rules'

interface ChessBoardProps {
  board: Board
  selectedPos: Position | null
  legalMoves: Position[]
  lastMove: Move | null
  playerColor: Color
  inCheck: boolean
  status: GameStatus
  turn: Color
  onCellClick: (pos: Position) => void
}

// 棋盘绘制常量
const PADDING = 40
const CELL_SIZE = 60
const BOARD_WIDTH = CELL_SIZE * 8
const BOARD_HEIGHT = CELL_SIZE * 9
const CANVAS_WIDTH = BOARD_WIDTH + PADDING * 2
const CANVAS_HEIGHT = BOARD_HEIGHT + PADDING * 2
const PIECE_RADIUS = 25

const COLORS = {
  boardBg: '#F0D9A0',
  line: '#5C3A1E',
  selectedBg: 'rgba(255, 215, 0, 0.5)',
  legalMoveDot: 'rgba(0, 150, 0, 0.5)',
  legalMoveCapture: 'rgba(220, 38, 38, 0.6)',
  lastMoveBg: 'rgba(100, 180, 255, 0.3)',
  checkBg: 'rgba(255, 0, 0, 0.25)',
  redPiece: '#C23B22',
  blackPiece: '#1A1A1A',
  pieceBorder: '#8B6914',
  pieceBg: '#FAEBD7',
}

// 坐标转换：逻辑坐标 → 屏幕像素坐标（考虑翻转）
const toScreen = (row: number, col: number, flipped: boolean): { x: number; y: number } => {
  const r = flipped ? 9 - row : row
  const c = flipped ? 8 - col : col
  return {
    x: PADDING + c * CELL_SIZE,
    y: PADDING + r * CELL_SIZE,
  }
}

// 屏幕像素坐标 → 逻辑坐标（考虑翻转）
const fromScreen = (x: number, y: number, flipped: boolean): { row: number; col: number } => {
  const c = Math.round((x - PADDING) / CELL_SIZE)
  const r = Math.round((y - PADDING) / CELL_SIZE)
  return {
    row: flipped ? 9 - r : r,
    col: flipped ? 8 - c : c,
  }
}

// 绘制兵/炮位置的星标记
const drawStar = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  const d = 4, g = 3
  const drawCorner = (dx: number, dy: number) => {
    ctx.beginPath(); ctx.moveTo(x + dx * g, y + dy * g); ctx.lineTo(x + dx * g, y + dy * (g + d)); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + dx * g, y + dy * g); ctx.lineTo(x + dx * (g + d), y + dy * g); ctx.stroke()
  }
  drawCorner(-1, -1)
  drawCorner(1, -1)
  drawCorner(-1, 1)
  drawCorner(1, 1)
}

const drawHalfStar = (ctx: CanvasRenderingContext2D, x: number, y: number, side: 'left' | 'right') => {
  const d = 4, g = 3
  const dx = side === 'right' ? 1 : -1
  ctx.beginPath(); ctx.moveTo(x + dx * g, y - g); ctx.lineTo(x + dx * g, y - g - d); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(x + dx * g, y - g); ctx.lineTo(x + dx * (g + d), y - g); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(x + dx * g, y + g); ctx.lineTo(x + dx * g, y + g + d); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(x + dx * g, y + g); ctx.lineTo(x + dx * (g + d), y + g); ctx.stroke()
}

const drawBoard = (ctx: CanvasRenderingContext2D, flipped: boolean) => {
  const dpr = window.devicePixelRatio || 1

  ctx.fillStyle = COLORS.boardBg
  ctx.fillRect(0, 0, CANVAS_WIDTH * dpr, CANVAS_HEIGHT * dpr)

  ctx.save()
  ctx.scale(dpr, dpr)

  ctx.strokeStyle = COLORS.line
  ctx.lineWidth = 1.5

  // 横线
  for (let r = 0; r < 10; r++) {
    const y = PADDING + r * CELL_SIZE
    ctx.beginPath()
    ctx.moveTo(PADDING, y)
    ctx.lineTo(PADDING + BOARD_WIDTH, y)
    ctx.stroke()
  }

  // 竖线（河界断开）
  for (let c = 0; c < 9; c++) {
    const x = PADDING + c * CELL_SIZE
    if (c === 0 || c === 8) {
      ctx.beginPath()
      ctx.moveTo(x, PADDING)
      ctx.lineTo(x, PADDING + BOARD_HEIGHT)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.moveTo(x, PADDING)
      ctx.lineTo(x, PADDING + 4 * CELL_SIZE)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x, PADDING + 5 * CELL_SIZE)
      ctx.lineTo(x, PADDING + BOARD_HEIGHT)
      ctx.stroke()
    }
  }

  // 九宫斜线 — 上方九宫
  ctx.beginPath()
  ctx.moveTo(PADDING + 3 * CELL_SIZE, PADDING)
  ctx.lineTo(PADDING + 5 * CELL_SIZE, PADDING + 2 * CELL_SIZE)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(PADDING + 5 * CELL_SIZE, PADDING)
  ctx.lineTo(PADDING + 3 * CELL_SIZE, PADDING + 2 * CELL_SIZE)
  ctx.stroke()

  // 九宫斜线 — 下方九宫
  ctx.beginPath()
  ctx.moveTo(PADDING + 3 * CELL_SIZE, PADDING + 7 * CELL_SIZE)
  ctx.lineTo(PADDING + 5 * CELL_SIZE, PADDING + 9 * CELL_SIZE)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(PADDING + 5 * CELL_SIZE, PADDING + 7 * CELL_SIZE)
  ctx.lineTo(PADDING + 3 * CELL_SIZE, PADDING + 9 * CELL_SIZE)
  ctx.stroke()

  // 星位标记
  ctx.lineWidth = 1.2
  const starPositions = [
    [2, 1], [2, 7], [7, 1], [7, 7],
    [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
    [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
  ]
  for (const [logicR, logicC] of starPositions) {
    const { x, y } = toScreen(logicR, logicC, flipped)
    const screenC = flipped ? 8 - logicC : logicC
    if (screenC > 0 && screenC < 8) {
      drawStar(ctx, x, y)
    } else if (screenC === 0) {
      drawHalfStar(ctx, x, y, 'right')
    } else {
      drawHalfStar(ctx, x, y, 'left')
    }
  }

  // 楚河汉界
  ctx.font = 'bold 28px serif'
  ctx.fillStyle = COLORS.line
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const riverY = PADDING + 4.5 * CELL_SIZE
  if (flipped) {
    // 翻转时：上方是红方（汉界），下方是黑方（楚河）
    ctx.fillText('汉 界', PADDING + 2 * CELL_SIZE, riverY)
    ctx.fillText('楚 河', PADDING + 6 * CELL_SIZE, riverY)
  } else {
    ctx.fillText('楚 河', PADDING + 2 * CELL_SIZE, riverY)
    ctx.fillText('汉 界', PADDING + 6 * CELL_SIZE, riverY)
  }

  ctx.restore()
}

const drawHighlights = (
  ctx: CanvasRenderingContext2D,
  board: Board,
  selectedPos: Position | null,
  legalMoves: Position[],
  lastMove: Move | null,
  inCheck: boolean,
  turn: Color,
  flipped: boolean,
) => {
  const dpr = window.devicePixelRatio || 1
  ctx.save()
  ctx.scale(dpr, dpr)

  // 上一步高亮
  if (lastMove) {
    for (const pos of [lastMove.from, lastMove.to]) {
      const { x, y } = toScreen(pos.row, pos.col, flipped)
      ctx.fillStyle = COLORS.lastMoveBg
      ctx.fillRect(x - CELL_SIZE / 2, y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE)
    }
  }

  // 将军高亮
  if (inCheck) {
    const kingPos = findKing(board, turn)
    if (kingPos) {
      const { x, y } = toScreen(kingPos.row, kingPos.col, flipped)
      ctx.fillStyle = COLORS.checkBg
      ctx.beginPath()
      ctx.arc(x, y, PIECE_RADIUS + 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255, 0, 0, 0.7)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(x, y, PIECE_RADIUS + 3, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  // 选中高亮
  if (selectedPos) {
    const { x, y } = toScreen(selectedPos.row, selectedPos.col, flipped)
    ctx.fillStyle = COLORS.selectedBg
    ctx.fillRect(x - CELL_SIZE / 2, y - CELL_SIZE / 2, CELL_SIZE, CELL_SIZE)
  }

  // 合法走法提示
  for (const pos of legalMoves) {
    const { x, y } = toScreen(pos.row, pos.col, flipped)
    const targetPiece = board[pos.row][pos.col]

    if (targetPiece) {
      ctx.strokeStyle = COLORS.legalMoveCapture
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(x, y, PIECE_RADIUS + 2, 0, Math.PI * 2)
      ctx.stroke()
    } else {
      ctx.fillStyle = COLORS.legalMoveDot
      ctx.beginPath()
      ctx.arc(x, y, 8, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.restore()
}

const drawPiece = (ctx: CanvasRenderingContext2D, piece: Piece, row: number, col: number, flipped: boolean) => {
  const dpr = window.devicePixelRatio || 1
  ctx.save()
  ctx.scale(dpr, dpr)

  const { x, y } = toScreen(row, col, flipped)
  const name = getPieceName(piece)
  const isRed = piece.color === 'red'

  // 棋子阴影
  ctx.shadowColor = 'rgba(0, 0, 0, 0.3)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetX = 2
  ctx.shadowOffsetY = 2

  // 棋子底色
  ctx.beginPath()
  ctx.arc(x, y, PIECE_RADIUS, 0, Math.PI * 2)
  ctx.fillStyle = COLORS.pieceBg
  ctx.fill()

  // 棋子边框
  ctx.shadowColor = 'transparent'
  ctx.lineWidth = 2
  ctx.strokeStyle = COLORS.pieceBorder
  ctx.stroke()

  // 内圈
  ctx.beginPath()
  ctx.arc(x, y, PIECE_RADIUS - 4, 0, Math.PI * 2)
  ctx.strokeStyle = isRed ? COLORS.redPiece : COLORS.blackPiece
  ctx.lineWidth = 1.5
  ctx.stroke()

  // 棋子文字
  ctx.font = 'bold 24px sans-serif'
  ctx.fillStyle = isRed ? COLORS.redPiece : COLORS.blackPiece
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(name, x, y + 2)

  ctx.restore()
}

const drawPieces = (ctx: CanvasRenderingContext2D, board: Board, flipped: boolean) => {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const piece = board[r][c]
      if (piece) drawPiece(ctx, piece, r, c, flipped)
    }
  }
}

// 将军提示
const drawCheckAlert = (ctx: CanvasRenderingContext2D, inCheck: boolean, turn: Color, flipped: boolean) => {
  if (!inCheck) return

  const dpr = window.devicePixelRatio || 1
  ctx.save()
  ctx.scale(dpr, dpr)

  const text = '将军！'
  ctx.font = 'bold 36px sans-serif'
  const metrics = ctx.measureText(text)
  const boxW = metrics.width + 30
  const boxH = 50
  const boxX = CANVAS_WIDTH / 2 - boxW / 2

  // 被将方在屏幕底部时，提示显示在底部
  const checkedAtBottom = (turn === 'red' && !flipped) || (turn === 'black' && flipped)
  const boxY = checkedAtBottom
    ? PADDING + BOARD_HEIGHT - boxH - 10
    : PADDING + 10

  ctx.fillStyle = 'rgba(200, 0, 0, 0.85)'
  ctx.beginPath()
  ctx.roundRect(boxX, boxY, boxW, boxH, 8)
  ctx.fill()

  ctx.fillStyle = '#FFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, CANVAS_WIDTH / 2, boxY + boxH / 2)

  ctx.restore()
}

// 游戏结束遮罩
const drawGameOver = (ctx: CanvasRenderingContext2D, status: GameStatus) => {
  if (status === 'playing') return

  const dpr = window.devicePixelRatio || 1
  ctx.save()
  ctx.scale(dpr, dpr)

  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

  const text = status === 'red_wins' ? '红方胜！'
    : status === 'black_wins' ? '黑方胜！'
    : '和棋'
  const subText = '点击右侧"新局"开始新一盘'

  const boxW = 260
  const boxH = 90
  const boxX = CANVAS_WIDTH / 2 - boxW / 2
  const boxY = CANVAS_HEIGHT / 2 - boxH / 2

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
  ctx.beginPath()
  ctx.roundRect(boxX, boxY, boxW, boxH, 12)
  ctx.fill()

  ctx.font = 'bold 32px sans-serif'
  ctx.fillStyle = status === 'red_wins' ? '#C23B22' : status === 'black_wins' ? '#1A1A1A' : '#666'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 10)

  ctx.font = '14px sans-serif'
  ctx.fillStyle = '#888'
  ctx.fillText(subText, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 22)

  ctx.restore()
}

export const ChessBoard = ({
  board, selectedPos, legalMoves, lastMove, playerColor, inCheck, status, turn, onCellClick,
}: ChessBoardProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const flipped = playerColor === 'black'
  const [showCheckAlert, setShowCheckAlert] = useState(false)

  // 将军提示：出现 2 秒后自动消失
  useEffect(() => {
    if (inCheck) {
      setShowCheckAlert(true)
      const timer = setTimeout(() => setShowCheckAlert(false), 2000)
      return () => clearTimeout(timer)
    }
    setShowCheckAlert(false)
  }, [inCheck, turn])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = CANVAS_WIDTH * dpr
    canvas.height = CANVAS_HEIGHT * dpr
    canvas.style.width = `${CANVAS_WIDTH}px`
    canvas.style.height = `${CANVAS_HEIGHT}px`

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    drawBoard(ctx, flipped)
    drawHighlights(ctx, board, selectedPos, legalMoves, lastMove, inCheck, turn, flipped)
    drawPieces(ctx, board, flipped)
    if (showCheckAlert) {
      drawCheckAlert(ctx, true, turn, flipped)
    }
    drawGameOver(ctx, status)
  }, [board, selectedPos, legalMoves, lastMove, inCheck, status, turn, flipped, showCheckAlert])

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    const { row, col } = fromScreen(x, y, flipped)

    if (row >= 0 && row < 10 && col >= 0 && col < 9) {
      onCellClick({ row, col })
    }
  }, [onCellClick, flipped])

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className="cursor-pointer"
      style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}
    />
  )
}
