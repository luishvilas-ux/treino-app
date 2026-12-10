/**
 * Aquecimento e alongamento guiados, escolhidos pelos grupos musculares do treino do dia.
 * Rotinas prontas e genéricas (sem impacto, sem carga). Puro: testado em tests/routines.test.mjs.
 */

export type RoutineStep = { name: string; seconds: number; howTo: string; perSide?: boolean };
export type Routine = { kind: "warmup" | "stretch"; title: string; steps: RoutineStep[] };
export type Focus = "upper" | "lower" | "full";

const UPPER = new Set(["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Antebraço"]);
const LOWER = new Set(["Quadríceps", "Posteriores de coxa", "Glúteos", "Panturrilha", "Adutores", "Abdutores"]);

/** Foco do treino: superiores, inferiores ou corpo todo (misto / indefinido). */
export function sessionFocus(groups: (string | null | undefined)[]): Focus {
  let up = 0;
  let low = 0;
  for (const g of groups) {
    if (!g) continue;
    if (UPPER.has(g)) up++;
    else if (LOWER.has(g)) low++;
  }
  if (up && !low) return "upper";
  if (low && !up) return "lower";
  if (up + low === 0) return "full";
  // Predominância clara (3 para 1) define o foco; senão, corpo todo.
  if (up >= low * 3) return "upper";
  if (low >= up * 3) return "lower";
  return "full";
}

const s = (name: string, seconds: number, howTo: string, perSide = false): RoutineStep => ({ name, seconds, howTo, perSide });

const WARMUP_BASE = [
  s("Marcha no lugar", 45, "Eleve os joelhos alternadamente e balance os braços, em ritmo confortável."),
  s("Polichinelo leve", 40, "Abra e feche pernas e braços. Se preferir sem impacto, abra uma perna de cada vez."),
];
const WARMUP: Record<Focus, RoutineStep[]> = {
  upper: [
    ...WARMUP_BASE,
    s("Círculos de braço", 30, "Braços estendidos ao lado do corpo, faça círculos pequenos aumentando aos poucos. Metade do tempo para cada sentido."),
    s("Abre e fecha no peito", 30, "Braços à frente na altura dos ombros: abra até sentir o peito alongar e feche cruzando."),
    s("Rotação de tronco", 30, "Em pé, mãos no peito, gire o tronco para um lado e para o outro sem mover o quadril."),
    s("Flexão na parede", 40, "Mãos na parede na altura do peito, desça o corpo devagar e empurre de volta."),
    s("Mobilidade de escápulas", 30, "Braços estendidos à frente: aproxime e afaste as escápulas sem dobrar os cotovelos."),
  ],
  lower: [
    ...WARMUP_BASE,
    s("Círculos de quadril", 30, "Mãos na cintura, faça círculos amplos com o quadril. Metade do tempo para cada sentido."),
    s("Agachamento livre", 45, "Pés na largura dos ombros, desça como se fosse sentar, só até onde for confortável."),
    s("Afundo alternado", 45, "Dê um passo à frente e desça o joelho de trás em direção ao chão. Alterne as pernas."),
    s("Ponte de glúteo", 40, "Deitado de barriga para cima, joelhos dobrados: suba o quadril contraindo o glúteo e desça devagar."),
    s("Panturrilha em pé", 30, "Suba na ponta dos pés e desça devagar, apoiando na parede se precisar."),
  ],
  full: [
    ...WARMUP_BASE,
    s("Círculos de braço", 30, "Braços estendidos ao lado do corpo, faça círculos pequenos aumentando aos poucos."),
    s("Agachamento livre", 45, "Pés na largura dos ombros, desça como se fosse sentar, só até onde for confortável."),
    s("Rotação de tronco", 30, "Em pé, mãos no peito, gire o tronco para um lado e para o outro sem mover o quadril."),
    s("Afundo alternado", 40, "Dê um passo à frente e desça o joelho de trás em direção ao chão. Alterne as pernas."),
    s("Flexão na parede", 30, "Mãos na parede na altura do peito, desça o corpo devagar e empurre de volta."),
  ],
};

const STRETCH: Record<Focus, RoutineStep[]> = {
  upper: [
    s("Peitoral na parede", 30, "Antebraço apoiado na parede na altura do ombro, gire o corpo para o lado oposto até sentir o peito.", true),
    s("Ombro cruzado", 30, "Leve um braço esticado à frente do peito e puxe com o outro, sem girar o tronco.", true),
    s("Tríceps atrás da cabeça", 30, "Dobre o cotovelo atrás da cabeça e puxe-o levemente com a outra mão.", true),
    s("Costas abraçando", 30, "Abrace os ombros ou estenda os braços à frente e arredonde as costas, afastando as escápulas."),
    s("Pescoço lateral", 20, "Incline a cabeça para o lado, ombros relaxados, sem forçar.", true),
  ],
  lower: [
    s("Posterior de coxa", 30, "Sentado, uma perna esticada: incline o tronco à frente com a coluna reta.", true),
    s("Quadríceps em pé", 30, "Segure o pé atrás puxando o calcanhar em direção ao glúteo, joelhos juntos. Apoie na parede.", true),
    s("Glúteo cruzado", 30, "Deitado, cruze o tornozelo sobre o joelho oposto e puxe a coxa de baixo em direção ao peito.", true),
    s("Panturrilha na parede", 30, "Mãos na parede, uma perna atrás esticada com o calcanhar no chão.", true),
    s("Borboleta", 30, "Sentado, solas dos pés juntas, deixe os joelhos caírem para os lados."),
  ],
  full: [
    s("Peitoral na parede", 30, "Antebraço apoiado na parede na altura do ombro, gire o corpo para o lado oposto.", true),
    s("Ombro cruzado", 25, "Leve um braço esticado à frente do peito e puxe com o outro.", true),
    s("Posterior de coxa", 30, "Sentado, uma perna esticada: incline o tronco à frente com a coluna reta.", true),
    s("Quadríceps em pé", 30, "Segure o pé atrás puxando o calcanhar em direção ao glúteo. Apoie na parede.", true),
    s("Glúteo cruzado", 30, "Deitado, cruze o tornozelo sobre o joelho oposto e puxe a coxa em direção ao peito.", true),
  ],
};

const FOCUS_LABEL: Record<Focus, string> = { upper: "membros superiores", lower: "membros inferiores", full: "corpo todo" };

/** Lado a lado: alongamentos "por lado" viram dois passos (direito e esquerdo). */
function expand(steps: RoutineStep[]): RoutineStep[] {
  return steps.flatMap((st) =>
    st.perSide
      ? [
          { ...st, name: `${st.name} (direito)`, perSide: false },
          { ...st, name: `${st.name} (esquerdo)`, perSide: false },
        ]
      : [st],
  );
}

export function warmupFor(focus: Focus): Routine {
  return { kind: "warmup", title: `Aquecimento · ${FOCUS_LABEL[focus]}`, steps: expand(WARMUP[focus]) };
}
export function stretchFor(focus: Focus): Routine {
  return { kind: "stretch", title: `Alongamento · ${FOCUS_LABEL[focus]}`, steps: expand(STRETCH[focus]) };
}

export function routineSeconds(r: Routine) {
  return r.steps.reduce((sum, st) => sum + st.seconds, 0);
}
