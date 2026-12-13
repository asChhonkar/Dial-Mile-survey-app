import { Contact, FlaskConical, LayoutDashboard, Rows3, Sparkles, Store, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", description: "Headline numbers, goal, funnel and channels", icon: LayoutDashboard },
  { href: "/dashboard/experiments", label: "Experiments", description: "Sell offer arms and the buy price test", icon: FlaskConical },
  { href: "/dashboard/market", label: "Market", description: "Budgets, brands, barriers and trust", icon: Store },
  { href: "/dashboard/responses", label: "Responses", description: "Every completed response", icon: Rows3 },
  { href: "/dashboard/leads", label: "Leads", description: "People who opted in to WhatsApp", icon: Contact },
  { href: "/dashboard/ai", label: "AI", description: "Generated summaries", icon: Sparkles },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/dashboard" ? pathname === "/dashboard" : pathname === href || pathname.startsWith(`${href}/`);
}
