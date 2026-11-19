"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const close = () => setMobileOpen(false);

  const nav = (
    <>
      <div className="sidebar-head">
        <Logo />
        <button className="icon-button mobile-close" onClick={close} aria-label="Close navigation">
          <Icon name="x" />
        </button>
      </div>
      <button className="workspace-switcher" type="button">
        <span className="workspace-monogram">ML</span>
        <span className="workspace-copy">
          <strong>Merismos launch</strong>
          <small>Growth workspace</small>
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
        <div className="system-health">
          <span className="health-mark" aria-hidden="true" />
          <div>
            <strong>Systems healthy</strong>
            <small>7 connectors checked</small>
          </div>
        </div>
        <div className="sidebar-user">
          <span className="avatar">NA</span>
          <span><strong>Workspace owner</strong><small>Full control</small></span>
          <button className="icon-button" aria-label="Workspace settings"><Icon name="more" /></button>
        </div>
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
