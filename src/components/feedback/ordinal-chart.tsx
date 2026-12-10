/**
 * Gráfico simples de uma série ordinal por ciclo (ex.: satisfação 1–5, adesão em 4 níveis).
 * Sem biblioteca: SVG com linha de 2px, marcadores ≥ 8px, grade discreta e rótulos de nível.
 * Passar o mouse/tocar num ponto mostra o valor (title nativo). Os mesmos dados aparecem na tabela da página.
 */
export function OrdinalChart({
  title,
  levels,
  points,
}: {
  title: string;
  /** Do mais baixo para o mais alto. */
  levels: readonly string[];
  /** Um ponto por ciclo (null = sem resposta). index = posição em levels. */
  points: { label: string; index: number | null }[];
}) {
  const W = 340;
  const rowH = 22;
  const padL = 136;
  const padR = 12;
  const padT = 10;
  const H = padT + rowH * (levels.length - 1) + 26;
  const n = points.length;
  const x = (i: number) => (n === 1 ? padL + (W - padL - padR) / 2 : padL + (i * (W - padL - padR)) / (n - 1));
  const y = (lvl: number) => padT + (levels.length - 1 - lvl) * rowH;

  // Linha só entre pontos consecutivos com resposta.
  const segs: string[] = [];
  let cur = "";
  points.forEach((p, i) => {
    if (p.index === null) {
      if (cur) segs.push(cur);
      cur = "";
      return;
    }
    cur += `${cur ? "L" : "M"}${x(i)},${y(p.index)}`;
  });
  if (cur) segs.push(cur);

  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-sm font-medium text-zinc-800">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${title} por ciclo`}>
        {levels.map((l, i) => (
          <g key={l}>
            <line x1={padL} x2={W - padR} y1={y(i)} y2={y(i)} className="stroke-zinc-100" strokeWidth={1} />
            <text x={padL - 8} y={y(i) + 4} textAnchor="end" fontSize={11} className="fill-zinc-500">
              {l}
            </text>
          </g>
        ))}
        {segs.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="var(--color-brand-600)" strokeWidth={2} strokeLinejoin="round" />
        ))}
        {points.map((p, i) => (
          <g key={i}>
            {p.index !== null ? (
              <circle cx={x(i)} cy={y(p.index)} r={5} className="fill-brand-600 stroke-surface" strokeWidth={2}>
                <title>{`${p.label}: ${levels[p.index]}`}</title>
              </circle>
            ) : (
              <text x={x(i)} y={padT + rowH * (levels.length - 1) / 2 + 4} textAnchor="middle" fontSize={11} className="fill-zinc-400">
                <title>{`${p.label}: sem resposta`}</title>–
              </text>
            )}
            <text x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} className="fill-zinc-500">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
