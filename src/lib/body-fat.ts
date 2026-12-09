/**
 * % de gordura por dobras cutâneas (Jackson & Pollock) + equação de Siri.
 * Usa 7 dobras quando todas estão preenchidas; senão 3 dobras (homem: peitoral,
 * abdominal e coxa; mulher: tríceps, suprailíaca e coxa).
 */
export type Skinfolds = {
  sf_chest: number | null;
  sf_abdominal: number | null;
  sf_thigh: number | null;
  sf_triceps: number | null;
  sf_subscapular: number | null;
  sf_suprailiac: number | null;
  sf_midaxillary: number | null;
};

export function bodyFatFromSkinfolds(sf: Skinfolds, sex: "M" | "F" | null, age: number | null) {
  if (!sex || age === null || age < 10 || age > 100) return null;
  const all7 = [sf.sf_chest, sf.sf_abdominal, sf.sf_thigh, sf.sf_triceps, sf.sf_subscapular, sf.sf_suprailiac, sf.sf_midaxillary];
  let density: number | null = null;
  let protocol = "";

  if (all7.every((v) => v !== null)) {
    const s = all7.reduce<number>((a, b) => a + (b as number), 0);
    density =
      sex === "M"
        ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * age
        : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * age;
    protocol = "Pollock 7 dobras";
  } else if (sex === "M" && sf.sf_chest !== null && sf.sf_abdominal !== null && sf.sf_thigh !== null) {
    const s = sf.sf_chest + sf.sf_abdominal + sf.sf_thigh;
    density = 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age;
    protocol = "Pollock 3 dobras";
  } else if (sex === "F" && sf.sf_triceps !== null && sf.sf_suprailiac !== null && sf.sf_thigh !== null) {
    const s = sf.sf_triceps + sf.sf_suprailiac + sf.sf_thigh;
    density = 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age;
    protocol = "Pollock 3 dobras";
  }
  if (!density) return null;
  const pct = 495 / density - 450;
  if (!Number.isFinite(pct) || pct < 2 || pct > 70) return null;
  return { pct: Math.round(pct * 10) / 10, protocol };
}

/** Idade (anos completos) em uma data, a partir da data de nascimento. */
export function ageOn(birth: string | null | undefined, on: string) {
  if (!birth) return null;
  const [by, bm, bd] = birth.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  let a = y - by;
  if (m < bm || (m === bm && d < bd)) a--;
  return a;
}

/** IMC = peso / altura². */
export function bmi(weight: number | null, heightCm: number | null) {
  if (!weight || !heightCm) return null;
  return Math.round((weight / (heightCm / 100) ** 2) * 10) / 10;
}
