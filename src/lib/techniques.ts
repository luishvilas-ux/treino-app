/**
 * Técnicas (variáveis) de treinamento que o treinador pode aplicar a um
 * exercício da ficha. Bi-set, tri-set e série gigante agrupam o exercício
 * com os seguintes da sessão (feitos em sequência, sem descanso entre eles).
 */
export const TECHNIQUES = {
  biset: {
    label: "Bi-set",
    group: 2,
    hint: "Este exercício + o próximo, em sequência e sem descanso entre eles. Descanse só depois do segundo.",
  },
  triset: {
    label: "Tri-set",
    group: 3,
    hint: "Este exercício + os 2 próximos, em sequência e sem descanso. Descanse só depois do terceiro.",
  },
  serie_gigante: {
    label: "Série gigante",
    group: 4,
    hint: "Este exercício + os 3 próximos, em sequência e sem descanso. Descanse só depois do último.",
  },
  piramide_crescente: {
    label: "Pirâmide crescente",
    hint: "A cada série, aumente a carga e faça menos repetições.",
  },
  piramide_decrescente: {
    label: "Pirâmide decrescente",
    hint: "Comece com a carga mais pesada e diminua a cada série, fazendo mais repetições.",
  },
  drop_set: {
    label: "Drop-set",
    hint: "Ao chegar na falha, reduza a carga (cerca de 20–30%) e continue sem descanso.",
  },
  rest_pause: {
    label: "Rest-pause",
    hint: "Ao chegar na falha, descanse 10–20 segundos e faça mais repetições com a mesma carga.",
  },
  cluster: {
    label: "Cluster set",
    hint: "Divida a série em blocos curtos de repetições, com 10–20 segundos de pausa entre eles.",
  },
  fst7: {
    label: "FST-7",
    hint: "7 séries com descanso curto (30–45 s), buscando máxima congestão muscular.",
  },
  gvt: {
    label: "GVT (10×10)",
    hint: "10 séries de 10 repetições com a mesma carga e descanso curto.",
  },
  isometria: {
    label: "Isometria",
    hint: "Segure a posição indicada pelo tempo combinado, sem movimentar.",
  },
  negativa: {
    label: "Negativa (excêntrica lenta)",
    hint: "Desça o peso bem devagar (3–5 segundos) em cada repetição.",
  },
  parciais: {
    label: "Repetições parciais",
    hint: "Após a falha, faça repetições curtas na parte do movimento que ainda conseguir.",
  },
  super_lento: {
    label: "Super lento",
    hint: "Suba e desça bem devagar (cerca de 4–5 segundos em cada fase).",
  },
} as const satisfies Record<string, { label: string; hint: string; group?: number }>;

export type TechniqueCode = keyof typeof TECHNIQUES;

export const TECHNIQUE_CODES = Object.keys(TECHNIQUES) as TechniqueCode[];

export function isTechniqueCode(code: string): code is TechniqueCode {
  return Object.hasOwn(TECHNIQUES, code);
}

export function getTechnique(code: string | null | undefined) {
  if (!code || !isTechniqueCode(code)) return null;
  const t = TECHNIQUES[code as TechniqueCode];
  return { code: code as TechniqueCode, label: t.label, hint: t.hint, group: "group" in t ? t.group : undefined };
}

export type GroupInfo = {
  /** Ex.: "Bi-set" */
  label: string;
  /** 1-based: posição dentro do grupo */
  index: number;
  size: number;
  isLast: boolean;
};

/**
 * Para uma lista ordenada de exercícios, diz quais formam bi-set/tri-set etc.
 * O exercício marcado "abre" o grupo e leva os seguintes.
 */
export function computeGroups(items: { technique: string | null }[]): (GroupInfo | null)[] {
  const result: (GroupInfo | null)[] = items.map(() => null);
  let i = 0;
  while (i < items.length) {
    const t = getTechnique(items[i].technique);
    if (t?.group) {
      const size = Math.min(t.group, items.length - i);
      if (size >= 2) {
        for (let k = 0; k < size; k++) {
          result[i + k] = { label: t.label, index: k + 1, size, isLast: k === size - 1 };
        }
        i += size;
        continue;
      }
    }
    i++;
  }
  return result;
}
