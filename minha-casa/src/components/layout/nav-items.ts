import {
  ArrowLeftRight, Bell, Briefcase, CalendarDays, Car, CreditCard, FileText, Goal, House, Landmark,
  ListChecks, PieChart, Settings, ShoppingCart, Sofa, Users, Wallet, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; phase?: number; module?: string };

/** Itens implementados (fase concluída) e planejados (phase = fase prevista). */
export const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Geral",
    items: [
      { href: "/", label: "Início", icon: House },
      { href: "/notificacoes", label: "Notificações", icon: Bell },
    ],
  },
  {
    title: "Finanças",
    items: [
      { href: "/financeiro/lancamentos", label: "Lançamentos", icon: ArrowLeftRight, module: "finance" },
      { href: "/financeiro/contas", label: "Contas", icon: Wallet, module: "finance" },
      { href: "/financeiro/cartoes", label: "Cartões", icon: CreditCard, phase: 2, module: "finance" },
      { href: "/financeiro/orcamento", label: "Orçamento", icon: PieChart, phase: 2, module: "finance" },
    ],
  },
  {
    title: "Casa",
    items: [
      { href: "/veiculos", label: "Veículos", icon: Car, phase: 3, module: "vehicles" },
      { href: "/rotinas", label: "Rotinas", icon: ListChecks, phase: 4, module: "home" },
      { href: "/agenda", label: "Agenda", icon: CalendarDays, phase: 4, module: "agenda" },
      { href: "/compras", label: "Compras", icon: ShoppingCart, phase: 4, module: "shopping" },
      { href: "/patrimonio", label: "Patrimônio", icon: Sofa, phase: 4, module: "assets" },
    ],
  },
  {
    title: "Planejamento",
    items: [
      { href: "/metas", label: "Metas", icon: Goal, phase: 5, module: "goals" },
      { href: "/documentos", label: "Documentos", icon: FileText, phase: 5, module: "documents" },
      { href: "/relatorios", label: "Relatórios", icon: Briefcase, phase: 5, module: "reports" },
    ],
  },
  {
    title: "Administração",
    items: [
      { href: "/familia", label: "Família", icon: Users },
      { href: "/configuracoes", label: "Configurações", icon: Settings },
    ],
  },
];

export const BANK_ICON = Landmark;
