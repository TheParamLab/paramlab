"use client";

import { paths } from "@paramlab/config";
import { cn } from "@paramlab/ui";
import { KeyRound, Settings, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const sidebarNavItems = [
  {
    title: "Профиль",
    href: paths.settings.profile,
    icon: User,
  },
  {
    title: "Аккаунт",
    href: paths.settings.root,
    icon: Settings,
  },
  {
    title: "Безопасность",
    href: paths.settings.security,
    icon: KeyRound,
  },
];

export function SettingsSidebar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Разделы настроек"
      className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col"
    >
      {sidebarNavItems.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active
                ? "bg-accent text-foreground shadow-xs"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}
