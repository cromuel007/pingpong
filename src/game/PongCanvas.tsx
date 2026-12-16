import { useCallback, useEffect, useRef } from 'react'
import type { SoundEvent } from './audio'

type Props = {
  active: boolean
  resetKey: number
  difficulty: number
  onScore: (player: 'player' | 'ai') => void
  onSound: (event: SoundEvent) => void
}

type Ball = { x: number; y: number; vx: number; vy: number; radius: number }
type Game = { width: number; height: number; playerY: number; aiY: number; paddleH: number; paddleW: number; ball: Ball; trail: { x: number; y: number }[]; flash: number; lastHit: number; hitSide: 'player' | 'ai' | null; hitAt: number; hitPower: number; playerSmashArmed: boolean; difficulty: number }

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

function freshGame(width: number, height: number, server?: 'player' | 'ai', difficulty = 0): Game {
  const speedMultiplier = 1 + Math.min(difficulty, 8) * 0.1
  const ball: Ball = { x: width / 2, y: height / 2, vx: width * 0.39 * speedMultiplier, vy: height * (Math.random() * 0.32 - 0.16) * speedMultiplier, radius: Math.max(5, Math.min(width, height) * 0.012) }
  if (server) {
    ball.x = server === 'player' ? width * 0.2 : width * 0.8
    ball.vx = Math.abs(ball.vx) * (server === 'player' ? 1 : -1)
  } else if (Math.random() < 0.5) ball.vx *= -1
  return { width, height, playerY: height / 2, aiY: height / 2, paddleH: Math.max(68, Math.min(height * 0.22, 120)), paddleW: 9, ball, trail: [], flash: 0, lastHit: 0, hitSide: null, hitAt: 0, hitPower: 1, playerSmashArmed: false, difficulty }
}

function drawStickPerson(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, time: number, strike: number) {
  const bob = Math.sin(time / 170) * 1.5
  const step = Math.sin(time / 105) * 4
  ctx.save()
  ctx.translate(x, y + bob)
  ctx.scale(Math.min(height / 70, 1.25), Math.min(height / 70, 1.25))
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.shadowColor = '#fff'
  ctx.shadowBlur = 12

  // Head and body.
  ctx.beginPath(); ctx.arc(0, -22, 8, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.arc(3, -24, 1, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill()
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 13); ctx.stroke()

  // The right arm swings forward on a hit; the left arm counter-swings.
  const idle = Math.sin(time / 125) * 4
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(-9, -1 + idle); ctx.lineTo(-13, 8 + idle); ctx.stroke()
  const elbowX = 9 + strike * 5
  const elbowY = -3 - strike * 9 + idle * .15
  const handX = 14 + strike * 22
  const handY = 5 - strike * 12
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(elbowX, elbowY); ctx.lineTo(handX, handY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(handX + 5, handY - 5); ctx.stroke()
  ctx.beginPath(); ctx.ellipse(handX + 9, handY - 10, 5, 7, .35, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(-8 + step, 25); ctx.lineTo(-11 + step, 34); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(0, 13); ctx.lineTo(8 - step, 25); ctx.lineTo(11 - step, 34); ctx.stroke()
  ctx.restore()
}

function drawRobot(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, time: number, strike: number) {
  const bob = Math.sin(time / 190 + 1) * 2
  const arm = Math.sin(time / 130) * 5
  ctx.save()
  ctx.translate(x, y + bob)
  ctx.scale(Math.min(height / 78, 1.25), Math.min(height / 78, 1.25))
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = 'rgba(255,255,255,.08)'
  ctx.shadowColor = '#fff'
  ctx.shadowBlur = 12

  // Antenna, face, and body.
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -27); ctx.stroke()
  ctx.beginPath(); ctx.arc(0, -38, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.roundRect(-17, -27, 34, 25, 6); ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.arc(-7, -16, 2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill()
  ctx.beginPath(); ctx.arc(7, -16, 2, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.roundRect(-12, 2, 24, 27, 5); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.arc(0, 12, 3, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill()

  // The robot's left arm swings toward the ball with its racket attached.
  const elbowX = -24 - strike * 5
  const elbowY = -7 + arm - strike * 5
  const handX = -22 - strike * 24
  const handY = -10 + arm - strike * 10
  ctx.beginPath(); ctx.moveTo(-17, 4); ctx.lineTo(elbowX, elbowY); ctx.lineTo(handX, handY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(handX - 5, handY + 5); ctx.stroke()
  ctx.beginPath(); ctx.ellipse(handX - 9, handY + 10, 5, 7, -.35, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(17, 4); ctx.lineTo(24, 10 - arm); ctx.lineTo(22, 18 - arm); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(-7, 29); ctx.lineTo(-10, 38); ctx.lineTo(-17, 38); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(7, 29); ctx.lineTo(10, 38); ctx.lineTo(17, 38); ctx.stroke()
  ctx.restore()
}

export default function PongCanvas({ active, resetKey, difficulty, onScore, onSound }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Game | null>(null)
  const pointerRef = useRef<number | null>(null)
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null)
  const scoreRef = useRef(onScore)
  scoreRef.current = onScore
  const soundRef = useRef(onSound)
  soundRef.current = onSound

  const resize = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
    const previous = gameRef.current
    const game = previous ?? freshGame(rect.width, rect.height, undefined, difficulty)
    if (previous) {
      const sx = rect.width / previous.width
      const sy = rect.height / previous.height
      game.playerY *= sy; game.aiY *= sy; game.ball.x *= sx; game.ball.y *= sy; game.ball.vx *= sx; game.ball.vy *= sy
      game.paddleH = Math.max(68, Math.min(rect.height * 0.22, 120))
      game.ball.radius = Math.max(5, Math.min(rect.width, rect.height) * 0.012)
    }
    game.width = rect.width; game.height = rect.height
    gameRef.current = game
  }, [difficulty])

  useEffect(() => {
    resize()
    const observer = new ResizeObserver(resize)
    if (canvasRef.current) observer.observe(canvasRef.current)
    return () => observer.disconnect()
  }, [resize])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    gameRef.current = freshGame(rect.width, rect.height, undefined, difficulty)
  }, [resetKey, difficulty])

  useEffect(() => {
    if (!active) return
    let frame = 0
    let previousTime = 0
    const draw = (time: number) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      const game = gameRef.current
      if (!canvas || !ctx || !game) { frame = requestAnimationFrame(draw); return }
      const dt = Math.min((time - (previousTime || time)) / 1000, 0.032)
      previousTime = time
      const { width, height, ball } = game
      const strike = (side: 'player' | 'ai') => game.hitSide === side ? Math.exp(-Math.max(0, time - game.hitAt) / 135) * game.hitPower : 0
      const playerStrike = strike('player')
      const aiStrike = strike('ai')
      const playerCenterY = game.playerY + game.paddleH / 2 - 5 - playerStrike * 12
      const aiCenterY = game.aiY + game.paddleH / 2 + Math.sin(time / 130) * 5 - aiStrike * 10
      const playerRacketX = 39 + 14 + playerStrike * 22 + 9 - 5
      const aiRacketX = width - 39 - 22 - aiStrike * 24 - 9 - 5
      const dpr = canvas.width / Math.max(width, 1)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const centerX = width / 2
      ctx.save(); ctx.setLineDash([9, 12]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(139, 157, 193, 0.2)'
      ctx.beginPath(); ctx.moveTo(centerX, 0); ctx.lineTo(centerX, height); ctx.stroke(); ctx.restore()

      if (dt > 0) {
        const target = ball.y - game.paddleH / 2
        const aiSpeed = height * Math.min(0.92 + game.difficulty * 0.06, 1.4)
        game.aiY += clamp(target - game.aiY, -aiSpeed * dt, aiSpeed * dt)
        game.aiY = clamp(game.aiY, 0, height - game.paddleH)

        ball.x += ball.vx * dt; ball.y += ball.vy * dt
        if (ball.y - ball.radius <= 0 || ball.y + ball.radius >= height) {
          ball.y = clamp(ball.y, ball.radius, height - ball.radius); ball.vy *= -1; game.flash = 0.18; soundRef.current('wall')
        }
        const racketWidth = 10
        const racketHeight = 14
        const hitPaddle = (paddleY: number, paddleX: number, direction: number, side: 'player' | 'ai', hitWidth = racketWidth, hitHeight = racketHeight, racketX = paddleX) => {
          if (ball.x + ball.radius < paddleX || ball.x - ball.radius > paddleX + hitWidth || ball.y + ball.radius < paddleY || ball.y - ball.radius > paddleY + hitHeight) return false
          if (game.lastHit === (side === 'player' ? 1 : 2)) return false
          ball.x = direction > 0 ? racketX + racketWidth + ball.radius : racketX - ball.radius
          const offset = clamp((ball.y - (paddleY + hitHeight / 2)) / (hitHeight / 2), -1, 1)
          const isSmash = side === 'player' ? game.playerSmashArmed : Math.random() < Math.min(0.28 + game.difficulty * 0.04, 0.55)
          if (side === 'player') game.playerSmashArmed = false
          const speed = Math.min(Math.hypot(ball.vx, ball.vy) * 1.055 * (isSmash ? 1.5 : 1), width * 1.6)
          const angle = offset * 0.85
          ball.vx = direction * speed * Math.cos(angle); ball.vy = speed * Math.sin(angle)
          game.flash = isSmash ? 0.45 : 0.28; game.lastHit = side === 'player' ? 1 : 2; game.hitSide = side; game.hitAt = time; game.hitPower = isSmash ? 1.7 : 1
          soundRef.current(isSmash ? 'smash' : 'paddle')
          return true
        }
        if (ball.vx < 0) {
          const playerHitWidth = 24
          const playerHitHeight = 42
          hitPaddle(playerCenterY - playerHitHeight / 2, playerRacketX - (playerHitWidth - racketWidth) / 2, 1, 'player', playerHitWidth, playerHitHeight, playerRacketX)
        }
        if (ball.vx > 0) hitPaddle(aiCenterY - racketHeight / 2, aiRacketX, -1, 'ai')
        if (ball.x + ball.radius < 0) { soundRef.current('score'); scoreRef.current('ai'); gameRef.current = freshGame(width, height, 'ai', game.difficulty) }
        else if (ball.x - ball.radius > width) { soundRef.current('score'); scoreRef.current('player'); gameRef.current = freshGame(width, height, 'player', game.difficulty) }
        game.flash = Math.max(0, game.flash - dt)
        game.trail.push({ x: ball.x, y: ball.y }); if (game.trail.length > 8) game.trail.shift()
      }

      game.trail.forEach((point, index) => {
        ctx.beginPath(); ctx.arc(point.x, point.y, ball.radius * (0.35 + index / game.trail.length * 0.55), 0, Math.PI * 2)
        ctx.fillStyle = `rgba(85, 245, 218, ${index / game.trail.length * 0.16})`; ctx.fill()
      })
      drawStickPerson(ctx, 39, game.playerY + game.paddleH / 2, game.paddleH, time, playerStrike)
      drawRobot(ctx, width - 39, game.aiY + game.paddleH / 2, game.paddleH, time, aiStrike)
      ctx.save(); ctx.shadowBlur = 22 + game.flash * 50; ctx.shadowColor = '#55f5da'; ctx.fillStyle = '#eafffb'
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2); ctx.fill(); ctx.restore()
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [active])

  const movePointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const game = gameRef.current
    if (!canvas || !game) return
    const bounds = canvas.getBoundingClientRect()
    const y = event.clientY - bounds.top
    if (event.clientX - bounds.left <= bounds.width / 2) game.playerY = clamp(y - game.paddleH / 2, 0, game.height - game.paddleH)
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (active && canvas) {
      const bounds = canvas.getBoundingClientRect()
      const x = event.clientX - bounds.left
      if (x <= bounds.width / 2) {
        const previous = lastTapRef.current
        if (previous && event.timeStamp - previous.time < 360 && Math.abs(x - previous.x) < 70 && Math.abs(event.clientY - previous.y) < 70) {
          if (gameRef.current) gameRef.current.playerSmashArmed = true
          lastTapRef.current = null
        } else lastTapRef.current = { time: event.timeStamp, x, y: event.clientY }
      } else lastTapRef.current = null
    }
    pointerRef.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    movePointer(event)
  }

  const handleDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const game = gameRef.current
    if (!active || !canvas || !game) return
    const bounds = canvas.getBoundingClientRect()
    if (event.clientX - bounds.left <= bounds.width / 2) game.playerSmashArmed = true
  }

  return <canvas ref={canvasRef} className="pong-canvas" aria-label="Ping pong game. Drag on the left side to move your paddle."
    onPointerDown={handlePointerDown}
    onDoubleClick={handleDoubleClick}
    onPointerMove={(event) => { if (pointerRef.current === event.pointerId) movePointer(event) }}
    onPointerUp={(event) => { pointerRef.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
    onPointerCancel={() => { pointerRef.current = null }} />
}
