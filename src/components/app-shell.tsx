"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { signOut } from "@/app/actions/auth";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { navItems } from "@/lib/demo-data";

const iconMap: Record<(typeof navItems)[number]["icon"], IconName> = {
  gauge: "gauge",
  plus: "plus",
  book: "book",
  network: "network",
  flask: "flask",
  send: "send",
  chart: "barChart",
  shield: "shield",
  guide: "book",
};

/** Screens that already run on real data once you're signed in. */
const LIVE_SCREENS = ["/onboarding", "/knowledge", "/guide"];

export type ShellAccount = { email: string; workspaceName: string | null; setupNeeded: boolean };

function initials(text: string): string {
  const words = text.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "M") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

export function AppShell({
  children,
  account,
  connected,
  liveAnalysis,
}: {
  children: React.ReactNode;
  account: ShellAccount | null;
  connected: number;
  liveAnalysis: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const close = () => setMobileOpen(false);

  const workspaceName = account ? account.workspaceName ?? "New workspace" : "Merismos launch";
  const showSampleNotice = account !== null && !LIVE_SCREENS.includes(pathname);

  const nav = (
    <>
      <div className="sidebar-head">
        <Logo />
        <button className="icon-button mobile-close" onClick={close} aria-label="Close navigation">
          <Icon name="x" />
        </button>
      </div>
      <button className="workspace-switcher" type="button">
        <span className="workspace-monogram">{initials(workspaceName)}</span>
        <span className="workspace-copy">
          <strong>{workspaceName}</strong>
          <small>{account ? "Growth workspace" : "Sample workspace"}</small>
        </span>
        <Icon name="chevronDown" size={16} />
      </button>
      <nav className="main-nav" aria-label="Primary navigation">
        <p className="nav-label">Operate</p>
        {navItems.slice(0, 1).map((item) => (
          <NavItem key={item.href} {...item} icon={iconMap[item.icon]} active={pathname === item.href} close={close} />
        ))}
        <p className="nav-label">Build</p>
        {navItems.slice(1, 6).map((item) => (
          <NavItem key={item.href} {...item} icon={iconMap[item.icon]} active={pathname === item.href} close={close} />
        ))}
        <p className="nav-label">Control</p>
        {navItems.slice(6).map((item) => (
          <NavItem key={item.href} {...item} icon={iconMap[item.icon]} active={pathname === item.href} close={close} />
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className={account?.setupNeeded ? "system-health attention" : "system-health"}>
          <span className={account ? "health-mark" : "health-mark idle"} aria-hidden="true" />
          <div>
            {account?.setupNeeded ? (
              <><strong>Database not set up</strong><small>Run npm run db:migrate</small></>
            ) : account ? (
              <><strong>Live workspace</strong><small>{connected} of 7 connections</small></>
            ) : (
              <><strong>Demo mode</strong><small>{liveAnalysis ? "Live analysis · no sign-in" : "Sample data · add keys to go live"}</small></>
            )}
          </div>
        </div>
        {account ? (
          <div className="sidebar-user">
            <span className="avatar">{initials(account.email)}</span>
            <span><strong title={account.email}>{account.email}</strong><small>Owner</small></span>
            <form action={signOut}>
              <button className="icon-button" type="submit" aria-label="Sign out" title="Sign out"><Icon name="logOut" size={17} /></button>
            </form>
          </div>
        ) : (
          <div className="sidebar-user">
            <span className="avatar">ML</span>
            <span><strong>Workspace owner</strong><small>Sample account</small></span>
            <button className="icon-button" aria-label="Workspace settings"><Icon name="more" /></button>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">{nav}</aside>
      <AnimatePresence>
        {mobileOpen ? (
          <>
            <motion.button
              className="mobile-backdrop"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={close}
              aria-label="Close navigation"
            />
            <motion.aside
              className="mobile-sidebar"
              initial={reduceMotion ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {nav}
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
      <main className="app-main">
        <div className="mobile-topbar">
          <button className="icon-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
          <Logo />
          <button className="icon-button" aria-label="Notifications"><Icon name="bell" /></button>
        </div>
        {account?.setupNeeded ? (
          <div className="shell-notice strong" role="status">
            <Icon name="alert" size={15} />
            <span><strong>The database isn&rsquo;t set up yet.</strong> Run <code>npm run db:migrate</code>, or paste <code>supabase/migrations/0001_phase1.sql</code> into the Supabase SQL editor.</span>
          </div>
        ) : showSampleNotice ? (
          <div className="shell-notice" role="status">
            <Icon name="layers" size={15} />
            <span><strong>Sample data.</strong> This screen connects to your real data in a later phase. New workspace and Knowledge are live.</span>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}

function NavItem({ href, label, icon, active, close }: { href: string; label: string; icon: IconName; active: boolean; close: () => void }) {
  return (
    <Link href={href} className={active ? "nav-item active" : "nav-item"} onClick={close} aria-current={active ? "page" : undefined}>
      <Icon name={icon} size={17} />
      <span>{label}</span>
      {label === "Outreach" ? <span className="nav-count">3</span> : null}
    </Link>
  );
}
