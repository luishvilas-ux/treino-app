/** Campos da avaliação física, usados pelo formulário, pela ação e pela tela. */
export const BASIC_FIELDS = [
  { name: "weight_kg", label: "Peso", unit: "kg", min: 20, max: 400 },
  { name: "height_cm", label: "Altura", unit: "cm", min: 80, max: 250 },
] as const;

export const CIRCUMFERENCE_FIELDS = [
  { name: "chest_cm", label: "Peitoral", unit: "cm", min: 20, max: 250 },
  { name: "waist_cm", label: "Cintura", unit: "cm", min: 20, max: 250 },
  { name: "abdomen_cm", label: "Abdômen", unit: "cm", min: 20, max: 250 },
  { name: "hip_cm", label: "Quadril", unit: "cm", min: 20, max: 250 },
  { name: "arm_cm", label: "Braço", unit: "cm", min: 10, max: 100 },
  { name: "thigh_cm", label: "Coxa", unit: "cm", min: 10, max: 150 },
  { name: "calf_cm", label: "Panturrilha", unit: "cm", min: 10, max: 100 },
] as const;

export const SKINFOLD_FIELDS = [
  { name: "sf_chest", label: "Peitoral", unit: "mm", min: 1, max: 80 },
  { name: "sf_abdominal", label: "Abdominal", unit: "mm", min: 1, max: 80 },
  { name: "sf_thigh", label: "Coxa", unit: "mm", min: 1, max: 80 },
  { name: "sf_triceps", label: "Tríceps", unit: "mm", min: 1, max: 80 },
  { name: "sf_subscapular", label: "Subescapular", unit: "mm", min: 1, max: 80 },
  { name: "sf_suprailiac", label: "Suprailíaca", unit: "mm", min: 1, max: 80 },
  { name: "sf_midaxillary", label: "Axilar média", unit: "mm", min: 1, max: 80 },
] as const;

export const PHOTO_FIELDS = [
  { name: "photo_front", label: "Frente" },
  { name: "photo_side", label: "Lado" },
  { name: "photo_back", label: "Costas" },
] as const;

export const NUMBER_FIELDS = [
  ...BASIC_FIELDS,
  { name: "body_fat_pct", label: "% de gordura", unit: "%", min: 2, max: 70 },
  ...CIRCUMFERENCE_FIELDS,
  ...SKINFOLD_FIELDS,
] as const;

export type NumberFieldName = (typeof NUMBER_FIELDS)[number]["name"];
export type PhotoFieldName = (typeof PHOTO_FIELDS)[number]["name"];

export const PHOTO_BUCKET = "progress-photos";
