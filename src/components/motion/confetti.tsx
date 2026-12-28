/** Chuva rápida de confete (CSS puro). Monte com uma `key` nova para disparar de novo. */
const COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#ef4444", "#a855f7", "#fbbf24"];

export function Confetti({ pieces = 28 }: { pieces?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden">
      {Array.from({ length: pieces }, (_, i) => {
        // Variação fixa por índice (sem aleatório na renderização).
        const x = ((i * 37) % 100) - 50;
        const drift = ((i * 53) % 60) - 30;
        const delay = (i % 7) * 40;
        const rot = (i * 97) % 360;
        return (
          <span
            key={i}
            className="confetti-piece"
            style={
              {
                left: `${50 + x * 0.9}%`,
                background: COLORS[i % COLORS.length],
                animationDelay: `${delay}ms`,
                "--drift": `${drift}vw`,
                "--rot": `${rot + 540}deg`,
                width: i % 3 ? 8 : 6,
                height: i % 3 ? 12 : 6,
                borderRadius: i % 4 === 0 ? 999 : 2,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
