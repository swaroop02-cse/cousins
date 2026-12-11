"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Camera,
  ChevronDown,
  Clock,
  FolderHeart,
  Heart,
  Home,
  Images,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Settings,
  Shield,
  Sun,
  Upload,
  User,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "@/components/ThemeProvider";
import type { Profile } from "@/types/database";
import { SignedImage } from "@/components/SignedImage";

const NAV_ITEMS = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/gallery", label: "Gallery", icon: Images },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/memories", label: "Memories", icon: Clock },
  { href: "/cousins", label: "Cousins", icon: Users },
  { href: "/favorites", label: "Favorites", icon: Heart },
];

export function AppShell({
  children,
  onOpenUpload,
}: {
  children: React.ReactNode;
  onOpenUpload?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !mounted) return;

      const [{ data: prof }, { count }, { data: branding }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("recipient_id", user.id)
          .is("read_at", null),
        supabase.from("app_settings").select("value").eq("key", "site_branding").maybeSingle(),
      ]);

      if (mounted) {
        if (prof) setProfile(prof as Profile);
        setUnreadCount(count ?? 0);
        const path = (branding?.value as { logoPath?: string } | null)?.logoPath || null;
        setLogoPath(path);
      }
    }

    loadUser();
    return () => {
      mounted = false;
    };
  }, [pathname]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const handleUploadClick = () => {
    if (onOpenUpload) {
      onOpenUpload();
    } else {
      router.push("/gallery?upload=true");
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `branding/site-logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("cousins-gallery")
      .upload(path, file, { contentType: file.type || "image/png", upsert: true });

    if (!error) {
      await supabase.from("app_settings").upsert({
        key: "site_branding",
        value: { logoPath: path },
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      });
      setLogoPath(path);
    }
    e.target.value = "";
  };

  const isAdmin = profile && ["admin", "super_admin"].includes(profile.role);

  return (
    <div className="min-h-screen flex flex-col text-[var(--text-primary)] pb-24 lg:pb-8">
      {/* Floating Frosted Glass Navbar */}
      <div className="sticky top-3 z-40 px-3 sm:px-6 pointer-events-none">
        <header className="pointer-events-auto max-w-7xl mx-auto glass-panel-medium rounded-full px-3.5 sm:px-5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative group">
              <Link
                href="/home"
                className="w-9 h-9 rounded-full overflow-hidden glass-btn-primary flex items-center justify-center block"
              >
                {logoPath ? (
                  <SignedImage
                    storagePath={logoPath}
                    alt="Cousins Forever Logo"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
              </Link>
              {isAdmin && (
                <>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    title="Change site logo picture"
                    aria-label="Change site logo picture"
                    className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--bg-surface)] border border-[var(--glass-border)] text-[var(--accent)] shadow flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                </>
              )}
            </div>
            <Link href="/home" className="font-bold text-sm sm:text-base tracking-tight whitespace-nowrap">
              COUSINS FOREVER <span className="text-[var(--coral)]">❤️</span>
            </Link>
          </div>

          {/* Center Floating Nav Pills */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    active
                      ? "bg-[var(--accent)] text-white dark:text-[#121212] shadow-sm"
                      : "text-[var(--text-primary)]/80 hover:text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Glass Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUploadClick}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full glass-btn-primary text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photos</span>
            </button>

            <Link
              href="/notifications"
              className="relative w-9 h-9 rounded-full glass-panel flex items-center justify-center hover:scale-105 transition-transform"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--coral)] text-white text-[10px] font-bold flex items-center justify-center shadow">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-full glass-panel flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-[var(--accent-secondary)]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--accent)]" />
              )}
            </button>

            {/* Profile Glass Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full glass-panel hover:scale-[1.02] transition-transform cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full overflow-hidden bg-[var(--accent)]/20 flex items-center justify-center text-xs font-semibold">
                  {profile?.avatar_path ? (
                    <SignedImage
                      storagePath={profile.avatar_path}
                      alt={profile.display_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{profile?.display_name?.charAt(0).toUpperCase() || "C"}</span>
                  )}
                </div>
                <span className="hidden md:inline text-xs font-medium max-w-[100px] truncate">
                  {profile?.display_name || "Profile"}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 mt-2.5 w-56 rounded-2xl glass-panel-strong py-2 z-50 animate-glass-in">
                    <div className="px-4 py-2.5 border-b border-[var(--glass-border)]">
                      <p className="text-sm font-semibold truncate">{profile?.full_name || "Family Member"}</p>
                      <p className="text-xs text-[var(--text-secondary)] capitalize">
                        {profile?.role?.replace("_", " ") || "cousin member"}
                      </p>
                    </div>
                    <Link
                      href="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-white/40 dark:hover:bg-white/10"
                    >
                      <User className="w-4 h-4 text-[var(--accent)]" />
                      My Profile
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-white/40 dark:hover:bg-white/10"
                    >
                      <Settings className="w-4 h-4 text-[var(--accent-secondary)]" />
                      Settings
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-[var(--accent)] font-medium hover:bg-white/40 dark:hover:bg-white/10"
                      >
                        <Shield className="w-4 h-4" />
                        Admin Dashboard
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-500 hover:bg-white/40 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
      </div>

      {/* Main Content */}
      <main className="flex-1 animate-glass-in">{children}</main>

      {/* Mobile Floating Upload Action Button */}
      <button
        type="button"
        onClick={handleUploadClick}
        className="sm:hidden fixed right-4 bottom-22 z-40 w-12 h-12 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer"
        aria-label="Upload Memory"
      >
        <Plus className="w-6 h-6 text-white" />
      </button>

      {/* Mobile Floating Glass Bottom Navigation */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 pointer-events-none">
        <nav className="pointer-events-auto glass-panel-strong rounded-full px-2 py-1.5">
          <div className="grid grid-cols-6 items-center">
            {[
              { href: "/home", label: "Home", icon: Home },
              { href: "/gallery", label: "Gallery", icon: Images },
              { href: "/albums", label: "Albums", icon: FolderHeart },
              { href: "/memories", label: "Timeline", icon: Clock },
              { href: "/favorites", label: "Saved", icon: Heart },
              { href: "/profile", label: "Profile", icon: User },
            ].map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full text-[10px] transition-colors ${
                    active ? "text-[var(--accent)] font-semibold bg-[var(--accent)]/12" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
