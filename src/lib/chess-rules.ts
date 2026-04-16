// 中国象棋规则引擎

export type Color = 'red' | 'black'
export type PieceType = 'king' | 'advisor' | 'bishop' | 'knight' | 'rook' | 'cannon' | 'pawn'

export interface Piece {
  type: PieceType
  color: Color
}

export type Board = (Piece | null)[][]

// 棋盘 10行 x 9列, board[row][col]
// row 0-4 = 黑方区域, row 5-9 = 红方区域
// 红方在下 (row 9), 黑方在上 (row 0)

export interface Position {
  row: number
  col: number
}

export interface Move {
  from: Position
  to: Position
  captured?: Piece
}

// UCI 坐标转换: a0-i9, 其中 a=col0, i=col8, 0=row9(红底), 9=row0(黑底)
export const posToUci = (pos: Position): string => {
  const col = String.fromCharCode(97 + pos.col) // a-i
  const row = 9 - pos.row // UCI: 0=红底(row9), 9=黑顶(row0)
  return `${col}${row}`
}

export const uciToPos = (uci: string): Position => {
  const col = uci.charCodeAt(0) - 97
  const row = 9 - parseInt(uci[1])
  return { row, col }
}

export const moveToUci = (move: Move): string => {
  return posToUci(move.from) + posToUci(move.to)
}

export const uciToMove = (uci: string): { from: Position; to: Position } => {
  return {
    from: uciToPos(uci.slice(0, 2)),
    to: uciToPos(uci.slice(2, 4)),
  }
}

// 初始棋盘
export const createInitialBoard = (): Board => {
  const board: Board = Array.from({ length: 10 }, () => Array(9).fill(null))

  // 黑方 (上方, row 0-4)
  board[0][0] = { type: 'rook', color: 'black' }
  board[0][1] = { type: 'knight', color: 'black' }
  board[0][2] = { type: 'bishop', color: 'black' }
  board[0][3] = { type: 'advisor', color: 'black' }
  board[0][4] = { type: 'king', color: 'black' }
  board[0][5] = { type: 'advisor', color: 'black' }
  board[0][6] = { type: 'bishop', color: 'black' }
  board[0][7] = { type: 'knight', color: 'black' }
  board[0][8] = { type: 'rook', color: 'black' }
  board[2][1] = { type: 'cannon', color: 'black' }
  board[2][7] = { type: 'cannon', color: 'black' }
  board[3][0] = { type: 'pawn', color: 'black' }
  board[3][2] = { type: 'pawn', color: 'black' }
  board[3][4] = { type: 'pawn', color: 'black' }
  board[3][6] = { type: 'pawn', color: 'black' }
  board[3][8] = { type: 'pawn', color: 'black' }

  // 红方 (下方, row 5-9)
  board[9][0] = { type: 'rook', color: 'red' }
  board[9][1] = { type: 'knight', color: 'red' }
  board[9][2] = { type: 'bishop', color: 'red' }
  board[9][3] = { type: 'advisor', color: 'red' }
  board[9][4] = { type: 'king', color: 'red' }
  board[9][5] = { type: 'advisor', color: 'red' }
  board[9][6] = { type: 'bishop', color: 'red' }
  board[9][7] = { type: 'knight', color: 'red' }
  board[9][8] = { type: 'rook', color: 'red' }
  board[7][1] = { type: 'cannon', color: 'red' }
  board[7][7] = { type: 'cannon', color: 'red' }
  board[6][0] = { type: 'pawn', color: 'red' }
  board[6][2] = { type: 'pawn', color: 'red' }
  board[6][4] = { type: 'pawn', color: 'red' }
  board[6][6] = { type: 'pawn', color: 'red' }
  board[6][8] = { type: 'pawn', color: 'red' }

  return board
}

// 棋盘转 FEN
export const boardToFen = (board: Board, turn: Color): string => {
  const pieceToChar: Record<string, string> = {
    'red-king': 'K', 'red-advisor': 'A', 'red-bishop': 'B',
    'red-knight': 'N', 'red-rook': 'R', 'red-cannon': 'C', 'red-pawn': 'P',
    'black-king': 'k', 'black-advisor': 'a', 'black-bishop': 'b',
    'black-knight': 'n', 'black-rook': 'r', 'black-cannon': 'c', 'black-pawn': 'p',
  }

  const rows: string[] = []
  for (let r = 0; r < 10; r++) {
    let empty = 0
    let row = ''
    for (let c = 0; c < 9; c++) {
      const piece = board[r][c]
      if (piece) {
        if (empty > 0) { row += empty; empty = 0 }
        row += pieceToChar[`${piece.color}-${piece.type}`]
      } else {
        empty++
      }
    }
    if (empty > 0) row += empty
    rows.push(row)
  }

  return `${rows.join('/')} ${turn === 'red' ? 'w' : 'b'} - - 0 1`
}

const inBounds = (r: number, c: number): boolean =>
  r >= 0 && r < 10 && c >= 0 && c < 9

// 九宫格范围
const inPalace = (r: number, c: number, color: Color): boolean => {
  if (c < 3 || c > 5) return false
  return color === 'red' ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2)
}

// 己方半场
const inOwnHalf = (r: number, color: Color): boolean =>
  color === 'red' ? r >= 5 : r <= 4

// 找到某方的将/帅位置
export const findKing = (board: Board, color: Color): Position | null => {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c]
      if (p && p.type === 'king' && p.color === color) return { row: r, col: c }
    }
  }
  return null
}

// 获取某个棋子的所有候选走法（不考虑被将军）
const getRawMoves = (board: Board, pos: Position): Position[] => {
  const piece = board[pos.row][pos.col]
  if (!piece) return []

  const { row, col } = pos
  const { type, color } = piece
  const moves: Position[] = []

  const addIfValid = (r: number, c: number) => {
    if (!inBounds(r, c)) return
    const target = board[r][c]
    if (target && target.color === color) return // 不能吃己方
    moves.push({ row: r, col: c })
  }

  switch (type) {
    case 'king': {
      // 上下左右各一步，限九宫
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nr = row + dr, nc = col + dc
        if (inPalace(nr, nc, color)) addIfValid(nr, nc)
      }
      break
    }

    case 'advisor': {
      // 斜走一步，限九宫
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nr = row + dr, nc = col + dc
        if (inPalace(nr, nc, color)) addIfValid(nr, nc)
      }
      break
    }

    case 'bishop': {
      // 斜走两步（田字），不能过河，中间不能有子（塞象眼）
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const nr = row + dr, nc = col + dc
        const mr = row + dr / 2, mc = col + dc / 2 // 象眼
        if (inBounds(nr, nc) && inOwnHalf(nr, color) && !board[mr][mc]) {
          addIfValid(nr, nc)
        }
      }
      break
    }

    case 'knight': {
      // 日字走法，先直后斜，蹩马腿检测
      const knightMoves: [number, number, number, number][] = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [-1, 2, 0, 1],
        [1, -2, 0, -1], [1, 2, 0, 1],
      ]
      for (const [dr, dc, lr, lc] of knightMoves) {
        const nr = row + dr, nc = col + dc
        if (inBounds(nr, nc) && !board[row + lr][col + lc]) {
          addIfValid(nr, nc)
        }
      }
      break
    }

    case 'rook': {
      // 直线走，遇子停
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        let nr = row + dr, nc = col + dc
        while (inBounds(nr, nc)) {
          if (board[nr][nc]) {
            if (board[nr][nc]!.color !== color) moves.push({ row: nr, col: nc })
            break
          }
          moves.push({ row: nr, col: nc })
          nr += dr; nc += dc
        }
      }
      break
    }

    case 'cannon': {
      // 直线走（不吃子），隔一子吃
      for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        let nr = row + dr, nc = col + dc
        let jumped = false
        while (inBounds(nr, nc)) {
          if (board[nr][nc]) {
            if (!jumped) {
              jumped = true // 找到炮架
            } else {
              // 隔子后可以吃敌方
              if (board[nr][nc]!.color !== color) {
                moves.push({ row: nr, col: nc })
              }
              break
            }
          } else if (!jumped) {
            moves.push({ row: nr, col: nc }) // 不吃子时直线走
          }
          nr += dr; nc += dc
        }
      }
      break
    }

    case 'pawn': {
      if (color === 'red') {
        // 红兵：未过河只能前进，过河可左右
        addIfValid(row - 1, col) // 前进
        if (row <= 4) { // 已过河
          addIfValid(row, col - 1)
          addIfValid(row, col + 1)
        }
      } else {
        // 黑卒：未过河只能前进，过河可左右
        addIfValid(row + 1, col)
        if (row >= 5) {
          addIfValid(row, col - 1)
          addIfValid(row, col + 1)
        }
      }
      break
    }
  }

  return moves
}

// 执行走棋（返回新棋盘，不修改原棋盘）
export const makeMove = (board: Board, move: Move): Board => {
  const newBoard = board.map(row => [...row])
  newBoard[move.to.row][move.to.col] = newBoard[move.from.row][move.from.col]
  newBoard[move.from.row][move.from.col] = null
  return newBoard
}

// 检查将帅是否面对面（飞将）
const kingsAreFacing = (board: Board): boolean => {
  const redKing = findKing(board, 'red')
  const blackKing = findKing(board, 'black')
  if (!redKing || !blackKing) return false
  if (redKing.col !== blackKing.col) return false

  // 检查中间是否有棋子
  const minRow = Math.min(redKing.row, blackKing.row)
  const maxRow = Math.max(redKing.row, blackKing.row)
  for (let r = minRow + 1; r < maxRow; r++) {
    if (board[r][redKing.col]) return false
  }
  return true
}

// 某方是否被将军
export const isInCheck = (board: Board, color: Color): boolean => {
  const kingPos = findKing(board, color)
  if (!kingPos) return true // 没有将/帅视为被将

  const opponent = color === 'red' ? 'black' : 'red'

  // 检查对方所有棋子是否能攻击到将/帅
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const piece = board[r][c]
      if (piece && piece.color === opponent) {
        const targets = getRawMoves(board, { row: r, col: c })
        if (targets.some(t => t.row === kingPos.row && t.col === kingPos.col)) {
          return true
        }
      }
    }
  }

  // 检查飞将
  if (kingsAreFacing(board)) return true

  return false
}

// 获取某个棋子的合法走法（排除走后被将军的）
export const getLegalMoves = (board: Board, pos: Position): Position[] => {
  const piece = board[pos.row][pos.col]
  if (!piece) return []

  const rawMoves = getRawMoves(board, pos)

  return rawMoves.filter(to => {
    const newBoard = makeMove(board, { from: pos, to })
    // 走完后自己不能被将军，且不能飞将
    return !isInCheck(newBoard, piece.color) && !kingsAreFacing(newBoard)
  })
}

// 某方是否还有合法走法
export const hasLegalMoves = (board: Board, color: Color): boolean => {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const piece = board[r][c]
      if (piece && piece.color === color) {
        if (getLegalMoves(board, { row: r, col: c }).length > 0) return true
      }
    }
  }
  return false
}

// 检查游戏状态
export type GameStatus = 'playing' | 'red_wins' | 'black_wins' | 'draw'

export const getGameStatus = (board: Board, currentTurn: Color): GameStatus => {
  // 当前走棋方没有合法走法
  if (!hasLegalMoves(board, currentTurn)) {
    return currentTurn === 'red' ? 'black_wins' : 'red_wins'
  }

  // 检查是否有将/帅被吃
  if (!findKing(board, 'red')) return 'black_wins'
  if (!findKing(board, 'black')) return 'red_wins'

  return 'playing'
}

// 棋子中文名
export const pieceNames: Record<string, string> = {
  'red-king': '帅', 'red-advisor': '仕', 'red-bishop': '相',
  'red-knight': '马', 'red-rook': '车', 'red-cannon': '炮', 'red-pawn': '兵',
  'black-king': '将', 'black-advisor': '士', 'black-bishop': '象',
  'black-knight': '马', 'black-rook': '车', 'black-cannon': '炮', 'black-pawn': '卒',
}

export const getPieceName = (piece: Piece): string =>
  pieceNames[`${piece.color}-${piece.type}`] || ''
