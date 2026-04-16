// Pikafish 引擎进程管理

import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { join } from 'path'

let engineProcess: ChildProcessWithoutNullStreams | null = null
let isReady = false
let outputBuffer = ''
let resolveOutput: ((lines: string[]) => void) | null = null

const getEnginePath = () => {
  const platform = process.platform
  const arch = process.arch

  if (platform === 'darwin' && arch === 'arm64') {
    return join(process.cwd(), 'engine', 'MacOS', 'pikafish-apple-silicon')
  }
  if (platform === 'darwin') {
    return join(process.cwd(), 'engine', 'MacOS', 'pikafish-apple-silicon')
  }
  // Linux / Windows 可后续扩展
  throw new Error(`Unsupported platform: ${platform} ${arch}`)
}

const getNnuePath = () => join(process.cwd(), 'engine', 'pikafish.nnue')

const startEngine = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (engineProcess) {
      resolve()
      return
    }

    try {
      const enginePath = getEnginePath()
      engineProcess = spawn(enginePath, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      engineProcess.stdout.setEncoding('utf-8')
      engineProcess.stdout.on('data', (data: string) => {
        outputBuffer += data
        const lines = outputBuffer.split('\n')
        outputBuffer = lines.pop() || '' // 最后一个可能不完整

        for (const line of lines) {
          if (resolveOutput) {
            // 收集所有输出直到遇到结束标记
          }
        }

        // 检查关键响应
        const fullText = data.toString()
        if (fullText.includes('uciok') || fullText.includes('readyok') || fullText.includes('bestmove')) {
          if (resolveOutput) {
            const allLines = (outputBuffer + data).split('\n').filter(Boolean)
            // 不在这里 resolve，等 waitFor 的逻辑处理
          }
        }
      })

      engineProcess.stderr.on('data', (data: Buffer) => {
        console.error('[Pikafish stderr]', data.toString())
      })

      engineProcess.on('exit', (code) => {
        console.log(`[Pikafish] exited with code ${code}`)
        engineProcess = null
        isReady = false
      })

      engineProcess.on('error', (err) => {
        console.error('[Pikafish] error:', err)
        engineProcess = null
        reject(err)
      })

      resolve()
    } catch (err) {
      reject(err)
    }
  })
}

// 发送命令并等待特定响应
const sendCommand = (cmd: string): void => {
  if (!engineProcess) throw new Error('Engine not started')
  engineProcess.stdin.write(cmd + '\n')
}

const waitFor = (endMarker: string, timeout = 30000): Promise<string[]> => {
  return new Promise((resolve, reject) => {
    if (!engineProcess) {
      reject(new Error('Engine not started'))
      return
    }

    const lines: string[] = []
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error(`Timeout waiting for ${endMarker}`))
    }, timeout)

    const onData = (data: string) => {
      const newLines = data.split('\n')
      for (const line of newLines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        lines.push(trimmed)
        if (trimmed.startsWith(endMarker)) {
          cleanup()
          resolve(lines)
          return
        }
      }
    }

    const cleanup = () => {
      clearTimeout(timer)
      engineProcess?.stdout.removeListener('data', onData)
    }

    engineProcess.stdout.on('data', onData)
  })
}

// 初始化引擎
export const initEngine = async (): Promise<void> => {
  if (isReady) return

  await startEngine()

  sendCommand('uci')
  await waitFor('uciok')

  // 配置 NNUE 文件路径
  sendCommand(`setoption name EvalFile value ${getNnuePath()}`)
  sendCommand('setoption name Threads value 2')
  sendCommand('setoption name Hash value 128')
  sendCommand('setoption name UCI_ShowWDL value true')

  sendCommand('isready')
  await waitFor('readyok')

  isReady = true
}

// 请求最佳走法
export const getBestMove = async (
  fen: string,
  depth: number,
): Promise<{ bestMove: string; score: number; pv: string[] }> => {
  await initEngine()

  sendCommand('ucinewgame')
  sendCommand('isready')
  await waitFor('readyok')

  sendCommand(`position fen ${fen}`)
  sendCommand(`go depth ${depth}`)

  const lines = await waitFor('bestmove', 60000)

  // 解析结果
  let bestMove = ''
  let score = 0
  let pv: string[] = []

  for (const line of lines) {
    if (line.startsWith('bestmove')) {
      bestMove = line.split(' ')[1]
    }
    if (line.startsWith('info') && line.includes('score') && line.includes(' pv ')) {
      // 取最后一个 info 行（最深层的搜索结果）
      const scoreMatch = line.match(/score cp (-?\d+)/)
      const mateMatch = line.match(/score mate (-?\d+)/)
      if (scoreMatch) score = parseInt(scoreMatch[1])
      if (mateMatch) score = parseInt(mateMatch[1]) > 0 ? 99999 : -99999

      const pvMatch = line.match(/ pv (.+)$/)
      if (pvMatch) pv = pvMatch[1].split(' ')
    }
  }

  return { bestMove, score, pv }
}

// 评估局面
export const evaluatePosition = async (
  fen: string,
  depth: number = 15,
): Promise<{ score: number; bestMove: string; pv: string[] }> => {
  return getBestMove(fen, depth)
}

// 关闭引擎
export const stopEngine = () => {
  if (engineProcess) {
    sendCommand('quit')
    engineProcess = null
    isReady = false
  }
}
