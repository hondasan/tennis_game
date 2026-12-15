import { MatchFormat, PlayerRole, ScoreState } from './types'

export function createInitialScore(format: MatchFormat): ScoreState {
  return {
    format,
    p1Games: 0,
    p2Games: 0,
    p1Points: 0,
    p2Points: 0,
    isTiebreak: format === 'tiebreak',
    server: 'P1',
    faults: 0,
    winner: null,
    pointNumberInTiebreak: 0,
  }
}

export function getServeSide(score: ScoreState): 'DEUCE' | 'AD' {
  if (score.isTiebreak) {
    return (score.p1Points + score.p2Points) % 2 === 0 ? 'DEUCE' : 'AD'
  }
  return (score.p1Points + score.p2Points) % 2 === 0 ? 'DEUCE' : 'AD'
}

export function formatPointLabel(p1Pts: number, p2Pts: number, isTiebreak: boolean): [string, string] {
  if (isTiebreak) {
    return [String(p1Pts), String(p2Pts)]
  }
  const map = ['0', '15', '30', '40']
  if (p1Pts >= 3 && p2Pts >= 3) {
    if (p1Pts === p2Pts) return ['40', '40']
    return p1Pts > p2Pts ? ['AD', '40'] : ['40', 'AD']
  }
  return [map[Math.min(3, p1Pts)], map[Math.min(3, p2Pts)]]
}

export function isDeuce(score: ScoreState): boolean {
  if (score.isTiebreak) return false
  return score.p1Points >= 3 && score.p2Points >= 3 && score.p1Points === score.p2Points
}

export function isMatchPointFor(score: ScoreState, role: PlayerRole): boolean {
  if (score.winner) return false
  const targetGames = score.format === 'games2' ? 2 : score.format === 'set6' ? 6 : 1
  const myPts = role === 'P1' ? score.p1Points : score.p2Points
  const oppPts = role === 'P1' ? score.p2Points : score.p1Points
  const myGames = role === 'P1' ? score.p1Games : score.p2Games
  const oppGames = role === 'P1' ? score.p2Games : score.p1Games

  if (score.isTiebreak) {
    return myPts >= 6 && myPts - oppPts >= 1
  }

  const onePointFromGame = myPts >= 3 && myPts - oppPts >= 1
  if (!onePointFromGame) return false

  if (score.format === 'games2') {
    return myGames + 1 >= targetGames
  }
  // set6
  return myGames + 1 >= 6 && myGames + 1 - oppGames >= 2
}

export interface PointAdvanceResult {
  nextScore: ScoreState
  gameWonBy: PlayerRole | null
  matchWonBy: PlayerRole | null
  specialBanner: string | null
}

export function awardPoint(score: ScoreState, winner: PlayerRole): PointAdvanceResult {
  const next: ScoreState = {
    ...score,
    faults: 0,
  }

  if (next.isTiebreak) {
    if (winner === 'P1') next.p1Points += 1
    else next.p2Points += 1
    next.pointNumberInTiebreak += 1

    const p1 = next.p1Points
    const p2 = next.p2Points
    if ((p1 >= 7 || p2 >= 7) && Math.abs(p1 - p2) >= 2) {
      const matchWinner: PlayerRole = p1 > p2 ? 'P1' : 'P2'
      if (next.format === 'set6') {
        if (matchWinner === 'P1') next.p1Games += 1
        else next.p2Games += 1
      }
      next.winner = matchWinner
      return {
        nextScore: next,
        gameWonBy: matchWinner,
        matchWonBy: matchWinner,
        specialBanner: 'GAME SET!',
      }
    }

    // タイブレークのサーバー交代（1ポイント目後、以降2ポイントごと）
    if (next.pointNumberInTiebreak % 2 === 1) {
      next.server = next.server === 'P1' ? 'P2' : 'P1'
    }

    let specialBanner: string | null = null
    if (isMatchPointFor(next, 'P1') || isMatchPointFor(next, 'P2')) {
      specialBanner = 'MATCH POINT'
    }
    return {
      nextScore: next,
      gameWonBy: null,
      matchWonBy: null,
      specialBanner,
    }
  }

  // 通常ゲーム
  if (winner === 'P1') next.p1Points += 1
  else next.p2Points += 1

  const p1 = next.p1Points
  const p2 = next.p2Points

  if ((p1 >= 4 || p2 >= 4) && Math.abs(p1 - p2) >= 2) {
    const gameWinner: PlayerRole = p1 > p2 ? 'P1' : 'P2'
    if (gameWinner === 'P1') next.p1Games += 1
    else next.p2Games += 1
    next.p1Points = 0
    next.p2Points = 0
    next.server = next.server === 'P1' ? 'P2' : 'P1'

    const targetGames = next.format === 'games2' ? 2 : 6
    const g1 = next.p1Games
    const g2 = next.p2Games

    if (next.format === 'games2') {
      if (g1 >= targetGames || g2 >= targetGames) {
        next.winner = gameWinner
        return {
          nextScore: next,
          gameWonBy: gameWinner,
          matchWonBy: gameWinner,
          specialBanner: 'GAME SET!',
        }
      }
    } else if (next.format === 'set6') {
      if ((g1 >= 6 || g2 >= 6) && Math.abs(g1 - g2) >= 2) {
        next.winner = gameWinner
        return {
          nextScore: next,
          gameWonBy: gameWinner,
          matchWonBy: gameWinner,
          specialBanner: 'GAME SET!',
        }
      }
      if (g1 === 6 && g2 === 6) {
        next.isTiebreak = true
        next.pointNumberInTiebreak = 0
      }
    }

    return {
      nextScore: next,
      gameWonBy: gameWinner,
      matchWonBy: null,
      specialBanner: 'GAME!',
    }
  }

  let specialBanner: string | null = null
  if (isMatchPointFor(next, 'P1') || isMatchPointFor(next, 'P2')) {
    specialBanner = 'MATCH POINT'
  } else if (isDeuce(next)) {
    specialBanner = 'DEUCE'
  }

  return {
    nextScore: next,
    gameWonBy: null,
    matchWonBy: null,
    specialBanner,
  }
}
