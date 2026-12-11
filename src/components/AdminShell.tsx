"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Flag,
  FolderHeart,
  HardDrive,
  Images,
  LayoutDashboard,
  MailPlus,
  Settings,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/invitations", label: "Invitations", icon: MailPlus },
  { href: "/admin/members", label: "Members", icon: Users },
  { href: "/admin/photos", label: "Photos", icon: Images },
  { href: "/admin/albums", label: "Albums", icon: FolderHeart },
  { href: "/admin/storage", label: "Storage", icon: HardDrive },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col lg:flex-row gap-6">
        <aside className="lg:w-60 shrink-0">
          <div className="rounded-3xl glass-panel-medium p-2.5 flex lg:flex-col gap-1 overflow-x-auto sticky top-20">
            {ADMIN_LINKS.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3.5 py-2.5 rounded-2xl text-sm font-medium flex items-center gap-2.5 whitespace-nowrap transition-all ${
                    active
                      ? "glass-btn-primary text-white"
                      : "text-[var(--text-secondary)] hover:bg-white/40 dark:hover:bg-white/10 hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </AppShell>
  );
}
