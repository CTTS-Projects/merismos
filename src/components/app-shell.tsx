"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { signOut } from "@/app/actions/auth";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { STEPS, type Progress } from "@/lib/steps";

/** Screens that are part of the guided path or its tools. Anything else is an older example screen. */
const LIVE_SCREENS = ["/", "/onboarding", "/planner", "/ads", "/guide", ...STEPS.map((step) => step.href)];

export type ShellAccount = { email: string; workspaceName: string | null; setupNeeded: boolean };

function initials(text: string): string {
  const words = text.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "M") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
}

export function AppShell({
  children,
  account,
  aiReady,
  progress,
}: {
  children: React.ReactNode;
  account: ShellAccount | null;
  aiReady: boolean;
  progress: Progress;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const close = () => setMobileOpen(false);

  const workspaceName = account ? account.workspaceName ?? "Your workspace" : "Example workspace";
  const showSampleNotice = !LIVE_SCREENS.includes(pathname);
  const done = STEPS.filter((step) => progress[step.key] === "done").length;

  const nav = (
    <>
      <div className="sidebar-head">
        <Logo />
        <button className="icon-button mobile-close" onClick={close} aria-label="Close menu">
          <Icon name="x" />
        </button>
      </div>
      <div className="workspace-name">
        <span className="workspace-monogram">{initials(workspaceName)}</span>
        <span className="workspace-copy">
          <strong>{workspaceName}</strong>
          <small>{done} of {STEPS.length} steps done</small>
        </span>
      </div>
      <span className="workspace-progress" aria-hidden="true"><span style={{ width: `${(done / STEPS.length) * 100}%` }} /></span>
      <nav className="main-nav" aria-label="Main menu">
        <NavLink href="/" label="Home" icon="gauge" active={pathname === "/"} close={close} />
        <p className="nav-label">Your steps</p>
        {STEPS.map((step) => {
          const state = progress[step.key];
          const active = pathname === step.href || (step.key === "business" && pathname === "/onboarding");
          return (
            <Link
              key={step.key}
              href={step.href}
              className={`nav-item nav-step${active ? " active" : ""}${state === "done" ? " done" : ""}`}
              onClick={close}
              aria-current={active ? "page" : undefined}
            >
              <Icon name={step.icon} size={18} />
              <span>{step.label}</span>
              {state === "done" ? (
                <span className="nav-done" title="Done">
                  <Icon name="check" size={14} strokeWidth={2.4} />
                  <span className="sr-only">(done)</span>
                </span>
              ) : null}
            </Link>
          );
        })}
        <p className="nav-label">Grow</p>
        <NavLink href="/ads" label="Ads" icon="megaphone" active={pathname === "/ads"} close={close} />
        <span className="nav-item nav-disabled" aria-disabled="true">
          <Icon name="send" size={18} />
          <span>Email outreach</span>
          <span className="nav-soon">Soon</span>
        </span>
        <p className="nav-label">More</p>
        <NavLink href="/planner" label="Test calculator" icon="calculator" active={pathname === "/planner"} close={close} />
        <NavLink href="/guide" label="Help" icon="help" active={pathname === "/guide"} close={close} />
      </nav>
      <div className="sidebar-foot">
        {account?.setupNeeded ? (
          <p className="sidebar-alert"><Icon name="alert" size={15} /><span>The database isn&rsquo;t set up yet.</span></p>
        ) : !aiReady ? (
          <p className="sidebar-alert"><Icon name="alert" size={15} /><span>Showing examples. Add your AI key to see real results.</span></p>
        ) : null}
        {account ? (
          <div className="sidebar-user">
            <span className="avatar">{initials(account.email)}</span>
            <span><strong title={account.email}>{account.email}</strong><small>Signed in</small></span>
            <form action={signOut}>
              <button className="icon-button" type="submit" aria-label="Sign out" title="Sign out"><Icon name="logOut" size={17} /></button>
            </form>
          </div>
        ) : (
          <div className="sidebar-user">
            <span className="avatar">EX</span>
            <span><strong>Example account</strong><small>Not signed in</small></span>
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
              aria-label="Close menu"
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
          <button className="icon-button" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <Logo />
          <span className="mobile-progress">{done}/{STEPS.length}</span>
        </div>
        {account?.setupNeeded ? (
          <div className="shell-notice strong" role="status">
            <Icon name="alert" size={15} />
            <span><strong>The database isn&rsquo;t set up yet.</strong> In Supabase, open SQL Editor and run each file in <code>supabase/migrations/</code>, in order.</span>
          </div>
        ) : showSampleNotice ? (
          <div className="shell-notice" role="status">
            <Icon name="layers" size={15} />
            <span><strong>Example screen.</strong> This part of Merismos isn&rsquo;t connected yet. <Link href="/">Back to your steps</Link></span>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}

function NavLink({ href, label, icon, active, close, soon = false }: { href: string; label: string; icon: IconName; active: boolean; close: () => void; soon?: boolean }) {
  return (
    <Link href={href} className={active ? "nav-item active" : "nav-item"} onClick={close} aria-current={active ? "page" : undefined}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
      {soon ? <span className="nav-soon">Soon</span> : null}
    </Link>
  );
}
