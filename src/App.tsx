import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameStatus, MangoGameCanvas } from './components/MangoGameCanvas';
import { soundEngine } from './utils/sound';

const BEST_SCORE_KEY = 'mango_catch_best_score';
const MAX_LIVES = 3;

export default function App() {
  const [status, setStatus] = useState<GameStatus>('IDLE');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      return saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
    } catch {
      return 0;
    }
  });
  const [runId, setRunId] = useState(0);
  const [muted, setMuted] = useState(false);
  const [touchDirection, setTouchDirection] = useState<-1 | 0 | 1>(0);

  const startGame = useCallback(() => {
    setScore(0);
    setLives(MAX_LIVES);
    setTouchDirection(0);
    setRunId((id) => id + 1);
    setStatus('PLAYING');
    soundEngine.playStart();
  }, []);

  const restartGame = useCallback(() => {
    setScore(0);
    setLives(MAX_LIVES);
    setTouchDirection(0);
    setRunId((id) => id + 1);
    setStatus('PLAYING');
    soundEngine.playStart();
  }, []);

  const handleGameOver = useCallback(
    (finalScore: number) => {
      setStatus('GAME_OVER');
      setTouchDirection(0);
      if (finalScore > bestScore) {
        setBestScore(finalScore);
        try {
          localStorage.setItem(BEST_SCORE_KEY, String(finalScore));
        } catch {
          // Ignore storage errors in restricted environments
        }
      }
    },
    [bestScore]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'PLAYING' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (status === 'IDLE') {
          startGame();
        } else {
          restartGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, startGame, restartGame]);

  return (
    <main className="h-dvh w-full bg-[#18261E] text-[#FAF7F0] flex flex-col items-center justify-center p-2 sm:p-5 overflow-hidden">
      <div className="w-full max-w-[820px] h-full max-h-[860px] flex flex-col rounded-2xl overflow-hidden border border-[#2F4739] bg-[#213328] shadow-2xl">
        {/* Top HUD Bar */}
        <header className="px-3.5 sm:px-6 py-3 border-b border-[#2F4739] bg-[#1D2D23] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-4 sm:gap-7">
            <h1
              className="text-lg sm:text-xl font-extrabold tracking-tight text-[#FAF7F0] whitespace-nowrap shrink-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mango Catch
            </h1>

            <div className="flex items-center gap-4 sm:gap-6">
              {/* Score */}
              <div className="flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
                <span className="text-xs sm:text-sm font-medium text-[#A8BFB0]">
                  Score
                </span>
                <span
                  className="text-xl sm:text-2xl font-bold tabular-nums text-amber-400"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {score}
                </span>
              </div>

              <span className="text-[#3C5846]" aria-hidden="true">
                /
              </span>

              {/* Lives */}
              <div
                className="flex items-center gap-1.5 whitespace-nowrap shrink-0"
                aria-label={`Lives remaining: ${lives} of ${MAX_LIVES}`}
              >
                <span className="text-xs sm:text-sm font-medium text-[#A8BFB0] mr-0.5 hidden xs:inline sm:inline">
                  Lives
                </span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: MAX_LIVES }).map((_, index) => {
                    const active = index < lives;
                    return (
                      <Heart
                        key={index}
                        className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-150 ${
                          active
                            ? 'text-red-500 fill-red-500 scale-100'
                            : 'text-[#445F4F] fill-transparent scale-90'
                        }`}
                        aria-hidden="true"
                      />
                    );
                  })}
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#C8D9CE] ml-0.5">
                  {lives}/{MAX_LIVES}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="w-10 h-10 flex items-center justify-center rounded-lg border border-[#354F3F] bg-[#24382C] text-[#D7E6DC] hover:bg-[#2C4536] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={restartGame}
              className="h-10 px-3.5 sm:px-4 inline-flex items-center gap-1.5 rounded-lg border border-[#3C5846] bg-[#294032] text-xs sm:text-sm font-semibold text-[#FAF7F0] hover:bg-[#334F3E] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span>Restart</span>
            </button>
          </div>
        </header>

        {/* Playfield Area */}
        <div className="relative flex-1 min-h-0">
          <MangoGameCanvas
            status={status}
            runId={runId}
            touchDirection={touchDirection}
            onScoreChange={setScore}
            onLivesChange={setLives}
            onGameOver={handleGameOver}
          />

          {/* Idle / Start Overlay */}
          {status === 'IDLE' && (
            <div className="absolute inset-0 bg-[#142019]/60 backdrop-blur-[2px] flex items-center justify-center p-5">
              <div className="w-full max-w-sm rounded-xl bg-[#1D2D23] border border-[#354F3F] p-6 sm:p-7 text-center shadow-2xl">
                <h2
                  className="text-3xl font-extrabold text-[#FAF7F0] tracking-tight"
                  style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
                >
                  Catch the Mangoes
                </h2>
                <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#C6D8CC]">
                  Move your basket left and right to catch ripe mangoes. Avoid falling bombs — each bomb costs 1 life.
                </p>

                <div className="mt-4 flex items-center justify-center gap-3 text-xs text-[#9AB3A3]">
                  <span>Arrow Keys on laptop</span>
                  <span aria-hidden="true">·</span>
                  <span>Drag or tap on mobile</span>
                </div>

                {bestScore > 0 && (
                  <p className="mt-3 text-xs font-semibold tabular-nums text-amber-300">
                    Best Score: {bestScore}
                  </p>
                )}

                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[44px] px-7 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {status === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#142019]/70 backdrop-blur-[2px] flex items-center justify-center p-5">
              <div className="w-full max-w-sm rounded-xl bg-[#1D2D23] border border-[#354F3F] p-6 sm:p-7 text-center shadow-2xl">
                <h2
                  className="text-3xl font-extrabold text-[#FAF7F0] tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Game Over
                </h2>
                <p className="mt-1.5 text-sm text-[#B7CCBE]">
                  You ran out of lives.
                </p>

                <div className="mt-5 py-3.5 px-4 rounded-lg bg-[#16231B] border border-[#2C4234] flex items-center justify-around">
                  <div>
                    <div className="text-xs text-[#9AB3A3]">Final Score</div>
                    <div
                      className="text-3xl font-extrabold tabular-nums text-amber-400 mt-0.5"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {score}
                    </div>
                  </div>
                  <div className="h-9 w-px bg-[#2C4234]" aria-hidden="true" />
                  <div>
                    <div className="text-xs text-[#9AB3A3]">Best Score</div>
                    <div
                      className="text-3xl font-extrabold tabular-nums text-[#FAF7F0] mt-0.5"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {bestScore}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={restartGame}
                    className="min-h-[44px] px-7 py-2.5 inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Restart</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Touch Controls Bar (hidden on desktop md+ where arrow keys are primary, drag works everywhere) */}
        <div className="md:hidden px-3 py-2.5 border-t border-[#2F4739] bg-[#1D2D23] grid grid-cols-2 gap-3 shrink-0 select-none">
          <button
            type="button"
            aria-label="Move basket left"
            onPointerDown={(e) => {
              e.preventDefault();
              setTouchDirection(-1);
            }}
            onPointerUp={() => setTouchDirection(0)}
            onPointerLeave={() => setTouchDirection(0)}
            onPointerCancel={() => setTouchDirection(0)}
            disabled={status !== 'PLAYING'}
            className="min-h-[48px] rounded-lg border border-[#3C5846] bg-[#263B2E] active:bg-amber-500 active:text-slate-950 active:border-amber-400 disabled:opacity-45 flex items-center justify-center gap-1.5 text-sm font-semibold text-[#FAF7F0] transition-colors touch-none cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            <span>Left</span>
          </button>

          <button
            type="button"
            aria-label="Move basket right"
            onPointerDown={(e) => {
              e.preventDefault();
              setTouchDirection(1);
            }}
            onPointerUp={() => setTouchDirection(0)}
            onPointerLeave={() => setTouchDirection(0)}
            onPointerCancel={() => setTouchDirection(0)}
            disabled={status !== 'PLAYING'}
            className="min-h-[48px] rounded-lg border border-[#3C5846] bg-[#263B2E] active:bg-amber-500 active:text-slate-950 active:border-amber-400 disabled:opacity-45 flex items-center justify-center gap-1.5 text-sm font-semibold text-[#FAF7F0] transition-colors touch-none cursor-pointer"
          >
            <span>Right</span>
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}
