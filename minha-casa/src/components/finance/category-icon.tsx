import {
  Baby, Briefcase, Car, CircleEllipsis, CirclePlus, Clock, Dumbbell, Gift, GraduationCap, Hammer, HeartPulse, Home, House,
  Landmark, PartyPopper, PawPrint, PiggyBank, Plane, Repeat, RotateCcw, Shield, ShoppingBag, ShoppingCart, Sparkles,
  Tag, TrendingUp, Utensils, Wrench, Zap, Smartphone, Shirt, Book, Bus, Coffee, Gamepad2, Music, type LucideIcon,
} from "lucide-react";

/** Ícones disponíveis para categorias (nome salvo no banco → componente). */
export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  "house": { icon: House, label: "Casa" }, "home": { icon: Home, label: "Imóvel" },
  "shopping-cart": { icon: ShoppingCart, label: "Mercado" }, "utensils": { icon: Utensils, label: "Refeição" },
  "coffee": { icon: Coffee, label: "Café" }, "heart-pulse": { icon: HeartPulse, label: "Saúde" },
  "graduation-cap": { icon: GraduationCap, label: "Educação" }, "book": { icon: Book, label: "Livros" },
  "baby": { icon: Baby, label: "Filhos" }, "car": { icon: Car, label: "Carro" }, "bus": { icon: Bus, label: "Transporte" },
  "shield": { icon: Shield, label: "Seguro" }, "landmark": { icon: Landmark, label: "Banco/Impostos" },
  "party-popper": { icon: PartyPopper, label: "Lazer" }, "plane": { icon: Plane, label: "Viagem" },
  "dumbbell": { icon: Dumbbell, label: "Esporte" }, "repeat": { icon: Repeat, label: "Assinatura" },
  "shopping-bag": { icon: ShoppingBag, label: "Compras" }, "shirt": { icon: Shirt, label: "Roupas" },
  "smartphone": { icon: Smartphone, label: "Celular" }, "gamepad-2": { icon: Gamepad2, label: "Jogos" },
  "music": { icon: Music, label: "Música" }, "paw-print": { icon: PawPrint, label: "Pets" },
  "wrench": { icon: Wrench, label: "Manutenção" }, "zap": { icon: Zap, label: "Energia" },
  "briefcase": { icon: Briefcase, label: "Trabalho" }, "trending-up": { icon: TrendingUp, label: "Rendimentos" },
  "gift": { icon: Gift, label: "Presente" }, "clock": { icon: Clock, label: "Horas" }, "hammer": { icon: Hammer, label: "Serviços" },
  "piggy-bank": { icon: PiggyBank, label: "Investimento" }, "rotate-ccw": { icon: RotateCcw, label: "Reembolso" },
  "sparkles": { icon: Sparkles, label: "Eventual" }, "circle-plus": { icon: CirclePlus, label: "Outras" },
  "circle-ellipsis": { icon: CircleEllipsis, label: "Outros" },
};

export function CategoryIcon({ name, color, className }: { name: string | null; color?: string | null; className?: string }) {
  const Icon = (name && CATEGORY_ICONS[name]?.icon) || Tag;
  return <Icon className={className ?? "size-4"} style={color ? { color } : undefined} aria-hidden />;
}
