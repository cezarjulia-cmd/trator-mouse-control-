import { useEffect, useRef, useState, useCallback } from "react";

const GAME_WIDTH = 480;
const GAME_HEIGHT = 600;
const TRACTOR_WIDTH = 64;
const TRACTOR_HEIGHT = 48;
const ITEM_SIZE = 40;
const GAME_DURATION = 30;
const ITEM_SPAWN_INTERVAL = 900;
const BASE_FALL_SPEED = 3;

type Item = {
  id: number;
  x: number;
  y: number;
  emoji: string;
  points: number;
  speed: number;
};

type GameState = "idle" | "playing" | "over";

const GOOD_ITEMS = [
  { emoji: "🌱", points: 10 },
  { emoji: "💧", points: 10 },
  { emoji: "☀️", points: 15 },
  { emoji: "🌿", points: 10 },
  { emoji: "♻️", points: 15 },
];

const BAD_ITEMS = [
  { emoji: "☠️", points: -10 },
  { emoji: "🛢️", points: -10 },
  { emoji: "🗑️", points: -5 },
  { emoji: "💀", points: -15 },
];

let nextId = 0;

function spawnItem(elapsed: number): Item {
  const isGood = Math.random() > 0.35;
  const pool = isGood ? GOOD_ITEMS : BAD_ITEMS;
  const type = pool[Math.floor(Math.random() * pool.length)];
  const speedBoost = Math.min(elapsed / GAME_DURATION, 0.6);
  return {
    id: nextId++,
    x: Math.random() * (GAME_WIDTH - ITEM_SIZE),
    y: -ITEM_SIZE,
    emoji: type.emoji,
    points: type.points,
    speed: BASE_FALL_SPEED + speedBoost * 2.5 + Math.random() * 1.5,
  };
}

function FlashMessage({ text, isPositive }: { text: string; isPositive: boolean }) {
  return (
    <div
      className="pointer-events-none select-none"
      style={{
        position: "absolute",
        top: "40%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        fontSize: 36,
        fontWeight: 900,
        color: isPositive ? "#22c55e" : "#ef4444",
        textShadow: "0 2px 8px rgba(0,0,0,0.4)",
        animation: "fadeUp 0.7s ease-out forwards",
        zIndex: 20,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
}

export default function App() {
  const gameAreaRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef<number>(0);
  const itemsRef = useRef<Item[]>([]);
  const tractorXRef = useRef<number>(GAME_WIDTH / 2 - TRACTOR_WIDTH / 2);
  const scoreRef = useRef<number>(0);
  const lastSpawnRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const [gameState, setGameState] = useState<GameState>("idle");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [tractorX, setTractorX] = useState(GAME_WIDTH / 2 - TRACTOR_WIDTH / 2);
  const [renderedItems, setRenderedItems] = useState<Item[]>([]);
  const [flash, setFlash] = useState<{ text: string; isPositive: boolean; key: number } | null>(null);

  const showFlash = useCallback((points: number) => {
    const isPositive = points > 0;
    setFlash({ text: isPositive ? `+${points}` : `${points}`, isPositive, key: Date.now() });
    setTimeout(() => setFlash(null), 700);
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const rect = gameAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = e.clientX - rect.left;
    const clamped = Math.max(0, Math.min(GAME_WIDTH - TRACTOR_WIDTH, relX - TRACTOR_WIDTH / 2));
    tractorXRef.current = clamped;
    setTractorX(clamped);
  }, []);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    e.preventDefault();
    const rect = gameAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const touch = e.touches[0];
    const relX = touch.clientX - rect.left;
    const clamped = Math.max(0, Math.min(GAME_WIDTH - TRACTOR_WIDTH, relX - TRACTOR_WIDTH / 2));
    tractorXRef.current = clamped;
    setTractorX(clamped);
  }, []);

  const stopGame = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    setGameState("over");
  }, []);

  const startGame = useCallback(() => {
    itemsRef.current = [];
    tractorXRef.current = GAME_WIDTH / 2 - TRACTOR_WIDTH / 2;
    scoreRef.current = 0;
    lastSpawnRef.current = 0;
    startTimeRef.current = performance.now();
    nextId = 0;
    setScore(0);
    setTimeLeft(GAME_DURATION);
    setTractorX(GAME_WIDTH / 2 - TRACTOR_WIDTH / 2);
    setRenderedItems([]);
    setFlash(null);
    setGameState("playing");
  }, []);

  useEffect(() => {
    if (gameState !== "playing") return;

    const el = gameAreaRef.current;
    if (!el) return;

    el.addEventListener("mousemove", handleMouseMove);
    el.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      el.removeEventListener("mousemove", handleMouseMove);
      el.removeEventListener("touchmove", handleTouchMove);
    };
  }, [gameState, handleMouseMove, handleTouchMove]);

  useEffect(() => {
    if (gameState !== "playing") return;

    function loop(now: number) {
      const elapsed = (now - startTimeRef.current) / 1000;
      const remaining = Math.max(0, GAME_DURATION - elapsed);

      setTimeLeft(Math.ceil(remaining));

      if (remaining <= 0) {
        setScore(scoreRef.current);
        stopGame();
        return;
      }

      if (now - lastSpawnRef.current > ITEM_SPAWN_INTERVAL) {
        itemsRef.current.push(spawnItem(elapsed));
        lastSpawnRef.current = now;
      }

      const tx = tractorXRef.current;
      const ty = GAME_HEIGHT - TRACTOR_HEIGHT - 8;

      const surviving: Item[] = [];
      let scoreDelta = 0;
      let hitPoints = 0;

      for (const item of itemsRef.current) {
        item.y += item.speed;

        const caught =
          item.y + ITEM_SIZE >= ty &&
          item.y <= ty + TRACTOR_HEIGHT &&
          item.x + ITEM_SIZE >= tx &&
          item.x <= tx + TRACTOR_WIDTH;

        if (caught) {
          scoreDelta += item.points;
          hitPoints = item.points;
        } else if (item.y < GAME_HEIGHT + ITEM_SIZE) {
          surviving.push(item);
        }
      }

      if (scoreDelta !== 0) {
        scoreRef.current = Math.max(0, scoreRef.current + scoreDelta);
        setScore(scoreRef.current);
        showFlash(hitPoints);
      }

      itemsRef.current = surviving;
      setRenderedItems([...surviving]);

      animFrameRef.current = requestAnimationFrame(loop);
    }

    animFrameRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [gameState, stopGame, showFlash]);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Segoe UI', sans-serif",
        padding: "16px",
      }}
    >
      <style>{`
        @keyframes fadeUp {
          0% { opacity: 1; transform: translate(-50%, -50%); }
          100% { opacity: 0; transform: translate(-50%, -130%); }
        }
        @keyframes fall {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes pulse-glow {
          0%, 100% { box-shadow: 0 0 20px rgba(34,197,94,0.4); }
          50% { box-shadow: 0 0 35px rgba(34,197,94,0.7); }
        }
      `}</style>

      <h1
        style={{
          color: "#fff",
          fontSize: 22,
          fontWeight: 800,
          marginBottom: 12,
          textShadow: "0 2px 8px rgba(0,0,0,0.5)",
          letterSpacing: "0.5px",
          textAlign: "center",
        }}
      >
        🌾 Jogo do Abastecimento Limpo
      </h1>

      <div
        style={{
          display: "flex",
          gap: 24,
          marginBottom: 12,
          color: "#fff",
          fontSize: 18,
          fontWeight: 700,
        }}
      >
        <span>⭐ {score}</span>
        <span>⏱️ {timeLeft}s</span>
      </div>

      <div
        ref={gameAreaRef}
        style={{
          position: "relative",
          width: GAME_WIDTH,
          maxWidth: "100%",
          height: GAME_HEIGHT,
          background: "linear-gradient(180deg, #87ceeb 0%, #b0e0e6 40%, #90ee90 70%, #228B22 100%)",
          borderRadius: 16,
          overflow: "hidden",
          cursor: gameState === "playing" ? "none" : "default",
          animation: gameState === "playing" ? "pulse-glow 2s infinite" : "none",
          border: "3px solid rgba(255,255,255,0.3)",
          userSelect: "none",
          touchAction: "none",
        }}
      >
        {gameState === "playing" && (
          <>
            <div
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                height: 60,
                background: "linear-gradient(180deg, #4ade80 0%, #16a34a 100%)",
                borderTop: "3px solid #15803d",
              }}
            />

            {renderedItems.map((item) => (
              <div
                key={item.id}
                style={{
                  position: "absolute",
                  left: item.x,
                  top: item.y,
                  width: ITEM_SIZE,
                  height: ITEM_SIZE,
                  fontSize: 28,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))",
                  transform: "rotate(-5deg)",
                }}
              >
                {item.emoji}
              </div>
            ))}

            <div
              style={{
                position: "absolute",
                left: tractorX,
                bottom: 8,
                width: TRACTOR_WIDTH,
                height: TRACTOR_HEIGHT,
                fontSize: 44,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "left 0.05s linear",
                filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.4))",
              }}
            >
              🚜
            </div>

            {flash && (
              <FlashMessage key={flash.key} text={flash.text} isPositive={flash.isPositive} />
            )}
          </>
        )}

        {gameState === "idle" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,0.55)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              padding: 32,
            }}
          >
            <div style={{ fontSize: 72 }}>🚜</div>
            <h2 style={{ color: "#fff", fontSize: 24, fontWeight: 800, textAlign: "center", margin: 0 }}>
              Abastecimento Limpo!
            </h2>
            <p style={{ color: "#d1fae5", fontSize: 14, textAlign: "center", lineHeight: 1.6, margin: 0 }}>
              Mova o <strong>mouse</strong> (ou dedo) para controlar o trator.<br />
              Colete os itens <strong>limpos</strong> 🌱💧☀️ e <strong>evite</strong> os poluentes ☠️🛢️🗑️<br />
              Você tem <strong>{GAME_DURATION} segundos</strong>!
            </p>
            <div style={{ display: "flex", gap: 20, fontSize: 13, color: "#a7f3d0" }}>
              <span>🌱 +10 pts</span>
              <span>☀️ +15 pts</span>
              <span>☠️ -10 pts</span>
              <span>🛢️ -10 pts</span>
            </div>
            <button
              onClick={startGame}
              style={{
                marginTop: 8,
                padding: "14px 40px",
                fontSize: 18,
                fontWeight: 800,
                background: "linear-gradient(135deg, #22c55e, #16a34a)",
                color: "#fff",
                border: "none",
                borderRadius: 50,
                cursor: "pointer",
                boxShadow: "0 4px 20px rgba(34,197,94,0.5)",
                letterSpacing: "0.5px",
              }}
            >
              ▶ Jogar Agora
            </button>
          </div>
        )}

        {gameState === "over" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(0,0,0,0.65)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              padding: 32,
            }}
          >
            <div style={{ fontSize: 64 }}>{score >= 80 ? "🏆" : score >= 40 ? "🌟" : "😢"}</div>
            <h2 style={{ color: "#fff", fontSize: 28, fontWeight: 900, margin: 0 }}>
              Fim de Jogo!
            </h2>
            <div
              style={{
                background: "rgba(255,255,255,0.1)",
                borderRadius: 16,
                padding: "16px 40px",
                textAlign: "center",
              }}
            >
              <div style={{ color: "#d1fae5", fontSize: 14, marginBottom: 4 }}>Pontuação Final</div>
              <div style={{ color: "#4ade80", fontSize: 48, fontWeight: 900 }}>{score}</div>
            </div>
            <div style={{ color: "#a7f3d0", fontSize: 15, textAlign: "center" }}>
              {score >= 100
                ? "Incrível! Agricultor sustentável! 🌾"
                : score >= 60
                ? "Muito bom! Continue assim! 👏"
                : score >= 30
                ? "Bom começo! Tente de novo! 💪"
                : "Pratique mais e melhore! 🌱"}
            </div>
            <button
              onClick={startGame}
              style={{
                marginTop: 8,
                padding: "14px 40px",
                fontSize: 18,
                fontWeight: 800,
                background: "linear-gradient(135deg, #22c55e, #16a34a)",
                color: "#fff",
                border: "none",
                borderRadius: 50,
                cursor: "pointer",
                boxShadow: "0 4px 20px rgba(34,197,94,0.5)",
              }}
            >
              🔄 Jogar de Novo
            </button>
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 12,
          color: "rgba(255,255,255,0.6)",
          fontSize: 13,
          textAlign: "center",
        }}
      >
        PC: mova o mouse • Celular: toque e arraste
      </div>
    </div>
  );
}
