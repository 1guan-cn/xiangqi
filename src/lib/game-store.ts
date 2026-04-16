// 游戏状态管理

import {
  type Board, type Color, type Move, type Position, type GameStatus, type Piece,
  createInitialBoard, makeMove, getLegalMoves, getGameStatus, isInCheck,
  boardToFen, moveToUci, getPieceName,
} from './chess-rules'

export type Difficulty = 'easy' | 'medium' | 'hard' | 'master'

export const difficultyConfig: Record<Difficulty, { label: string; depth: number }> = {
  easy: { label: '初学者', depth: 2 },
  medium: { label: '中级', depth: 8 },
  hard: { label: '高级', depth: 15 },
  master: { label: '大师', depth: 22 },
}

export interface MoveRecord {
  move: Move
  fen: string
  score?: number // 引擎评估分
  bestMove?: string // 引擎推荐的最佳走法
  piece: Piece
  captured?: Piece
  notation: string // 中文棋谱记法
}

export interface GameState {
  board: Board
  turn: Color
  status: GameStatus
  playerColor: Color
  difficulty: Difficulty
  selectedPos: Position | null
  legalMoves: Position[]
  moveHistory: MoveRecord[]
  currentMoveIndex: number // 复盘时当前步数
  isThinking: boolean // AI 正在思考
  mode: 'play' | 'review' // 对弈 / 复盘
  lastMove: Move | null
  inCheck: boolean // 当前走棋方是否被将军
  capturedPieces: { red: Piece[]; black: Piece[] } // 被吃掉的棋子
}

export const createInitialState = (
  playerColor: Color = 'red',
  difficulty: Difficulty = 'medium'
): GameState => ({
  board: createInitialBoard(),
  turn: 'red',
  status: 'playing',
  playerColor,
  difficulty,
  selectedPos: null,
  legalMoves: [],
  moveHistory: [],
  currentMoveIndex: -1,
  isThinking: false,
  mode: 'play',
  lastMove: null,
  inCheck: false,
  capturedPieces: { red: [], black: [] },
})

// 生成简单的中文记法
const generateNotation = (board: Board, move: Move, piece: Piece): string => {
  const name = getPieceName(piece)
  const fromCol = move.from.col + 1
  const toCol = move.to.col + 1
  const captured = board[move.to.row][move.to.col]
  const captureStr = captured ? `吃${getPieceName(captured)}` : ''

  if (move.from.col === move.to.col) {
    // 同列移动
    const dir = piece.color === 'red'
      ? (move.to.row < move.from.row ? '进' : '退')
      : (move.to.row > move.from.row ? '进' : '退')
    const steps = Math.abs(move.to.row - move.from.row)
    return `${name}${fromCol}${dir}${steps}${captureStr}`
  } else {
    const dir = piece.color === 'red'
      ? (move.to.row < move.from.row ? '进' : move.to.row > move.from.row ? '退' : '平')
      : (move.to.row > move.from.row ? '进' : move.to.row < move.from.row ? '退' : '平')
    return `${name}${fromCol}${dir}${toCol}${captureStr}`
  }
}

export type GameAction =
  | { type: 'SELECT_PIECE'; pos: Position }
  | { type: 'MOVE_PIECE'; to: Position }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'AI_MOVE'; move: Move; score?: number }
  | { type: 'SET_THINKING'; thinking: boolean }
  | { type: 'NEW_GAME'; playerColor: Color; difficulty: Difficulty }
  | { type: 'ENTER_REVIEW' }
  | { type: 'REVIEW_GO_TO'; index: number }
  | { type: 'EXIT_REVIEW' }
  | { type: 'UNDO' }
  | { type: 'UPDATE_MOVE_SCORE'; index: number; score: number; bestMove: string }

export const gameReducer = (state: GameState, action: GameAction): GameState => {
  switch (action.type) {
    case 'SELECT_PIECE': {
      const piece = state.board[action.pos.row][action.pos.col]
      if (!piece || piece.color !== state.turn || state.turn !== state.playerColor) {
        return state
      }
      if (state.status !== 'playing' || state.mode !== 'play') return state

      const legalMoves = getLegalMoves(state.board, action.pos)
      return { ...state, selectedPos: action.pos, legalMoves }
    }

    case 'MOVE_PIECE': {
      if (!state.selectedPos || state.status !== 'playing' || state.mode !== 'play') return state

      const isLegal = state.legalMoves.some(
        m => m.row === action.to.row && m.col === action.to.col
      )
      if (!isLegal) return state

      const piece = state.board[state.selectedPos.row][state.selectedPos.col]!
      const captured = state.board[action.to.row][action.to.col] || undefined
      const move: Move = { from: state.selectedPos, to: action.to, captured }
      const newBoard = makeMove(state.board, move)
      const nextTurn: Color = state.turn === 'red' ? 'black' : 'red'
      const newStatus = getGameStatus(newBoard, nextTurn)
      const fen = boardToFen(newBoard, nextTurn)
      const notation = generateNotation(state.board, move, piece)

      const check = isInCheck(newBoard, nextTurn)
      const record: MoveRecord = { move, fen, piece, captured, notation }

      const newCaptured = { ...state.capturedPieces }
      if (captured) {
        newCaptured[captured.color] = [...newCaptured[captured.color], captured]
      }

      return {
        ...state,
        board: newBoard,
        turn: nextTurn,
        status: newStatus,
        selectedPos: null,
        legalMoves: [],
        moveHistory: [...state.moveHistory, record],
        currentMoveIndex: state.moveHistory.length,
        lastMove: move,
        inCheck: check,
        capturedPieces: newCaptured,
      }
    }

    case 'CLEAR_SELECTION':
      return { ...state, selectedPos: null, legalMoves: [] }

    case 'AI_MOVE': {
      if (state.status !== 'playing') return state

      const aiPiece = state.board[action.move.from.row][action.move.from.col]
      if (!aiPiece) return state

      const captured = state.board[action.move.to.row][action.move.to.col] || undefined
      const move = { ...action.move, captured }
      const newBoard = makeMove(state.board, move)
      const nextTurn: Color = state.turn === 'red' ? 'black' : 'red'
      const newStatus = getGameStatus(newBoard, nextTurn)
      const fen = boardToFen(newBoard, nextTurn)
      const notation = generateNotation(state.board, move, aiPiece)

      const check = isInCheck(newBoard, nextTurn)
      // AI 返回的 score 是走棋方（AI）视角，统一转为红方视角存储
      const redScore = action.score !== undefined
        ? (state.turn === 'red' ? action.score : -action.score)
        : undefined
      const record: MoveRecord = {
        move, fen, piece: aiPiece, captured, notation,
        score: redScore,
      }

      const newCaptured = { ...state.capturedPieces }
      if (captured) {
        newCaptured[captured.color] = [...newCaptured[captured.color], captured]
      }

      return {
        ...state,
        board: newBoard,
        turn: nextTurn,
        status: newStatus,
        moveHistory: [...state.moveHistory, record],
        currentMoveIndex: state.moveHistory.length,
        isThinking: false,
        lastMove: move,
        inCheck: check,
        capturedPieces: newCaptured,
      }
    }

    case 'SET_THINKING':
      return { ...state, isThinking: action.thinking }

    case 'NEW_GAME':
      return createInitialState(action.playerColor, action.difficulty)

    case 'ENTER_REVIEW':
      return { ...state, mode: 'review', selectedPos: null, legalMoves: [] }

    case 'REVIEW_GO_TO': {
      if (action.index < -1 || action.index >= state.moveHistory.length) return state

      // 从初始局面重放到指定步数
      let board = createInitialBoard()
      let lastMove: Move | null = null
      for (let i = 0; i <= action.index; i++) {
        const rec = state.moveHistory[i]
        lastMove = rec.move
        board = makeMove(board, rec.move)
      }

      return {
        ...state,
        board,
        currentMoveIndex: action.index,
        selectedPos: null,
        legalMoves: [],
        lastMove,
      }
    }

    case 'UNDO': {
      // 悔棋：撤回玩家和 AI 各一步（共 2 步）
      if (state.moveHistory.length < 2) return state

      const newHistory = state.moveHistory.slice(0, -2)
      let board = createInitialBoard()
      let lastMove: Move | null = null
      const newCaptured: { red: Piece[]; black: Piece[] } = { red: [], black: [] }
      for (const rec of newHistory) {
        board = makeMove(board, rec.move)
        lastMove = rec.move
        if (rec.captured) {
          newCaptured[rec.captured.color] = [...newCaptured[rec.captured.color], rec.captured]
        }
      }

      return {
        ...state,
        board,
        turn: state.playerColor,
        status: 'playing',
        selectedPos: null,
        legalMoves: [],
        moveHistory: newHistory,
        currentMoveIndex: newHistory.length - 1,
        lastMove,
        inCheck: false,
        isThinking: false,
        capturedPieces: newCaptured,
      }
    }

    case 'EXIT_REVIEW': {
      // 恢复到最新局面
      let board = createInitialBoard()
      let lastMove: Move | null = null
      for (const rec of state.moveHistory) {
        board = makeMove(board, rec.move)
        lastMove = rec.move
      }

      return {
        ...state,
        mode: 'play',
        board,
        currentMoveIndex: state.moveHistory.length - 1,
        selectedPos: null,
        legalMoves: [],
        lastMove,
      }
    }

    case 'UPDATE_MOVE_SCORE': {
      const newHistory = [...state.moveHistory]
      newHistory[action.index] = {
        ...newHistory[action.index],
        score: action.score,
        bestMove: action.bestMove,
      }
      return { ...state, moveHistory: newHistory }
    }

    default:
      return state
  }
}

// 获取当前 FEN
export const getCurrentFen = (state: GameState): string =>
  boardToFen(state.board, state.turn)

// 获取走棋历史的 UCI 格式
export const getMovesUci = (state: GameState): string[] =>
  state.moveHistory.map(r => moveToUci(r.move))
