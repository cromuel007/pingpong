import { useEffect, useRef, useState } from 'react'
import { MoveVertical, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import PongCanvas from './game/PongCanvas'
import { createPongAudio } from './game/audio'
import type { PongAudio, SoundEvent } from './game/audio'

type Phase = 'ready' | 'playing' | 'paused' | 'over'
type PageViewResponse = { success?: unknown; count?: unknown }

const API_URL = 'https://portfolio-api.tubbylab.com'
let pageViewRequest: Promise<PageViewResponse> | null = null

export default function App() {
  const [phase, setPhase] = useState<Phase>('ready')
  const [playerScore, setPlayerScore] = useState(0)
  const [aiScore, setAiScore] = useState(0)
  const [resetKey, setResetKey] = useState(0)
  const [difficulty, setDifficulty] = useState(0)
  const [playerFlag, setPlayerFlag] = useState('🌐')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [visitorCount, setVisitorCount] = useState<number | null>(null)
  const audioRef = useRef<PongAudio | null>(null)

  useEffect(() => () => audioRef.current?.dispose(), [])

  useEffect(() => {
    let mounted = true
    pageViewRequest ??= fetch(`${API_URL}/api/pageviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: window.location.origin,
        referrer: document.referrer || null,
      }),
    }).then((response) => {
      if (!response.ok) throw new Error(`Page view request failed (${response.status})`)
      return response.json() as Promise<PageViewResponse>
    })

    pageViewRequest
      .then((data) => {
        if (mounted && data.success && typeof data.count === 'number') setVisitorCount(data.count)
      })
      .catch((error: unknown) => {
        if (mounted) console.error('Failed to record page view:', error)
      })

    return () => { mounted = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('https://ipapi.co/json/', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Unable to look up location')
        return response.json() as Promise<{ country_code?: unknown }>
      })
      .then(({ country_code }) => {
        if (typeof country_code !== 'string' || !/^[a-z]{2}$/i.test(country_code)) return
        const flag = [...country_code.toUpperCase()]
          .map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 127397))
          .join('')
        setPlayerFlag(flag)
      })
      .catch(() => {
        // Keep the globe if location lookup is unavailable.
      })
    return () => controller.abort()
  }, [])

  const scorePoint = (player: 'player' | 'ai') => {
    if (player === 'player') {
      const next = playerScore + 1
      setPlayerScore(next)
      if (next >= 5) { setPhase('over'); audioRef.current?.finish('win') }
    } else {
      const next = aiScore + 1
      setAiScore(next)
      if (next >= 5) { setPhase('over'); audioRef.current?.finish('lose') }
    }
  }
  const startMatch = () => {
    if (soundEnabled) {
      audioRef.current ??= createPongAudio()
      audioRef.current.start()
    }
    setPhase('playing')
  }
  const pauseMatch = () => { audioRef.current?.pause(); setPhase('paused') }
  const restart = () => { setPlayerScore(0); setAiScore(0); setResetKey((key) => key + 1); startMatch() }
  const playAgain = () => {
    setDifficulty((level) => Math.min(level + 1, 8))
    setPlayerScore(0)
    setAiScore(0)
    setResetKey((key) => key + 1)
    startMatch()
  }
  const toggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    if (!next) audioRef.current?.setMuted(true)
    else {
      audioRef.current?.setMuted(false)
      if (phase === 'playing') startMatch()
    }
  }
  const playSound = (event: SoundEvent) => audioRef.current?.play(event)
  const winner = playerScore >= 5 ? 'You win!' : 'AI wins!'

  return <main className="app-shell">
    <div className="ambient ambient-one" /><div className="ambient ambient-two" />
    <header className="topbar"><a className="brand" href="#home" aria-label="Pingpong home"><span className="brand-mark" role="img" aria-label="eggplant">🍆</span><span>PING<span className="brand-light">PONG</span></span></a><div className="status"><span className={`status-dot ${phase === 'playing' ? 'live' : ''}`} />{phase === 'playing' ? 'MATCH LIVE' : phase === 'paused' ? 'PAUSED' : phase === 'over' ? 'MATCH ENDED' : 'ARCADE MODE'}</div><span className="best-label">FIRST TO <b>5</b></span></header>

    <section className="game-layout" aria-label="Ping pong match">
      <div className="scoreboard">
        <div className="score-card player-card"><div className="player-identity"><span className="player-icon player-icon-human" role="img" aria-label="your country flag">{playerFlag}</span><div><span className="player-name">YOU</span><span className="player-caption">PLAYER 01</span></div></div><span className="score-number player-score">{playerScore}</span></div>
        <div className="versus">VS</div>
        <div className="score-card ai-card"><span className="score-number ai-score">{aiScore}</span><div className="player-identity ai-identity"><div><span className="player-name">CPU</span><span className="player-caption">AI OPPONENT</span></div><span className="player-icon player-icon-ai" role="img" aria-label="robot">🤖</span></div></div>
      </div>

      <div className="court-wrap"><div className="court-frame"><PongCanvas active={phase === 'playing'} resetKey={resetKey} difficulty={difficulty} onScore={scorePoint} onSound={playSound} />
        {phase === 'ready' && <div className="overlay ready-overlay"><p>Drag on the left side to control your paddle.</p><button className="primary-button" onClick={startMatch}>Start game</button><div className="key-hint"><span className="hint-pill">TOUCH</span> &nbsp; OR &nbsp; <span className="hint-pill">DRAG</span></div></div>}
        {phase === 'paused' && <div className="overlay compact-overlay paused-overlay"><span className="overlay-symbol">Ⅱ</span><div className="eyebrow">TAKE YOUR TIME</div><h2>Game paused</h2><button className="primary-button" onClick={startMatch}>Resume</button></div>}
        {phase === 'over' && <div className="overlay compact-overlay"><span className="overlay-symbol">{playerScore >= 5 ? playerFlag : '🤖'}</span><div className="eyebrow">FINAL SCORE &nbsp; {playerScore} — {aiScore}</div><h2>{winner}</h2><p>{playerScore >= 5 ? 'What a rally. The court is yours.' : 'Good match. Ready for a rematch?'}</p><button className="primary-button" onClick={playAgain}>Play again</button></div>}
      </div></div>

      <div className="controls-row"><div className="control-note"><span className="control-icon"><MoveVertical aria-hidden="true" /></span><span><b>Drag to move</b><small>Anywhere on the left side</small></span></div><div className="action-buttons"><button className="icon-button sound-toggle" aria-label={soundEnabled ? 'Mute sound and music' : 'Enable sound and music'} onClick={toggleSound}>{soundEnabled ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}{soundEnabled ? 'Sound on' : 'Sound off'}</button>{phase === 'playing' && <button className="icon-button" aria-label="Pause game" onClick={pauseMatch}><Pause aria-hidden="true" />Pause</button>}{phase !== 'over' && <button className="icon-button" aria-label="Restart game" onClick={restart}><RotateCcw aria-hidden="true" />Restart</button>}</div></div>
    </section>
    <footer className="copyright">© 2026 <a href="https://tubbylab.com/" target="_blank" rel="noreferrer">Cromuel</a> 🍆. All rights reserved.{visitorCount !== null && <span className="visitor-count"> · {visitorCount} visits</span>}</footer>
  </main>
}
