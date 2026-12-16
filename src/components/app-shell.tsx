"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { signOut } from "@/app/actions/auth";
import { BusinessSwitcher, type SwitcherBusiness } from "@/components/business-switcher";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { initials } from "@/lib/business";
import { STEPS, type Progress } from "@/lib/steps";

export type ShellAccount = { email: string; workspaceName: string | null; setupNeeded: boolean; businesses: SwitcherBusiness[]; currentId: string | null };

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

  const nav = (
    <>
      <div className="sidebar-head">
        <Logo />
        <button className="icon-button mobile-close" onClick={close} aria-label="Close menu">
          <Icon name="x" />
        </button>
      </div>
      {account && !account.setupNeeded && account.businesses.length > 0 ? (
        <BusinessSwitcher businesses={account.businesses} currentId={account.currentId} onDone={close} />
      ) : (
        <div className="workspace-name">
          <span className="workspace-monogram">{initials(workspaceName)}</span>
          <span className="workspace-copy">
            <strong>{workspaceName}</strong>
          </span>
        </div>
      )}
      <nav className="main-nav" aria-label="Main menu">
        <NavLink href="/" label="Home" icon="gauge" active={pathname === "/"} close={close} />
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
        <span className="nav-divider" aria-hidden="true" />
        <NavLink href="/agent" label="Agent" icon="bot" active={pathname === "/agent"} close={close} />
        <NavLink href="/ads" label="Ads" icon="megaphone" active={pathname === "/ads"} close={close} />
        <NavLink href="/pages" label="Landing pages" icon="layers" active={pathname === "/pages" || pathname.startsWith("/pages/")} close={close} />
        <NavLink href="/outreach" label="Outreach" icon="send" active={pathname === "/outreach"} close={close} />
        <NavLink href="/content" label="Content" icon="pen" active={pathname === "/content"} close={close} />
        <NavLink href="/brand" label="Brand kit" icon="type" active={pathname === "/brand"} close={close} />
        <NavLink href="/publicity" label="Publicity" icon="fileText" active={pathname === "/publicity" || pathname.startsWith("/publicity/")} close={close} />
        <NavLink href="/best-seller" label="Best-seller plan" icon="trophy" active={pathname === "/best-seller"} close={close} />
        <NavLink href="/guide" label="Help" icon="help" active={pathname === "/guide" || pathname === "/planner"} close={close} />
      </nav>
      <div className="sidebar-foot">
        {account?.setupNeeded ? (
          <p className="sidebar-alert"><Icon name="alert" size={15} /><span>The database isn&rsquo;t set up yet.</span></p>
        ) : !aiReady ? (
          <p className="sidebar-alert"><Icon name="alert" size={15} /><span>Showing examples. Add your AI key to see real results.</span></p>
        ) : null}
        {account ? (
          <>
            <div className="sidebar-user">
              <span className="avatar">{initials(account.email)}</span>
              <span><strong title={account.email}>{account.email}</strong><small>Signed in</small></span>
            </div>
            <form action={signOut}>
              <button className="sidebar-signout" type="submit"><Icon name="logOut" size={16} />Sign out</button>
            </form>
          </>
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
          <span className="mobile-topbar-spacer" aria-hidden="true" />
        </div>
        {account?.setupNeeded ? (
          <div className="shell-notice strong" role="status">
            <Icon name="alert" size={15} />
            <span><strong>The database isn&rsquo;t set up yet.</strong> It sets itself up on the next deploy, or run <code>npm run db:migrate</code> on your computer.</span>
          </div>
        ) : null}
        {children}
      </main>
    </div>
  );
}

function NavLink({ href, label, icon, active, close }: { href: string; label: string; icon: IconName; active: boolean; close: () => void }) {
  return (
    <Link href={href} className={active ? "nav-item active" : "nav-item"} onClick={close} aria-current={active ? "page" : undefined}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
    </Link>
  );
}
