"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { signOut } from "@/app/actions/auth";
import { switchBusiness } from "@/app/actions/business";
import { BusinessSwitcher, type SwitcherBusiness } from "@/components/business-switcher";
import { Icon, type IconName } from "@/components/icon";
import { Logo } from "@/components/logo";
import { PendingButton } from "@/components/pending-button";
import { SetupShell } from "@/components/setup-shell";
import { WorkspaceLink } from "@/components/workspace-link";
import { WorkspaceArtwork } from "@/components/workspace-artwork";
import { WorkspaceDrawer } from "@/components/workspace-drawer";
import { WorkspaceLoader } from "@/components/workspace-loader";
import { WorkspaceSearch } from "@/components/workspace-search";
import { initials } from "@/lib/business";
import { setupStepFor } from "@/lib/setup";
import { STEPS, type Progress } from "@/lib/steps";

/** The rarer tools, folded under "More" so the menu stays short. */
const MORE: { href: string; label: string; icon: IconName }[] = [
  { href: "/pages", label: "Landing pages", icon: "layers" },
  { href: "/content", label: "Content", icon: "pen" },
  { href: "/brand", label: "Brand kit", icon: "type" },
  { href: "/publicity", label: "Publicity", icon: "fileText" },
  { href: "/best-seller", label: "Best-seller plan", icon: "trophy" },
];

const within = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);
/** Everything "Your business" covers: the six steps, the profile and the business settings. */
const BUSINESS_PATHS = ["/your-business", "/onboarding", "/business", ...STEPS.map((step) => step.href)];

function openSearch(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector("input")?.focus();
}

export type ShellAccount = { email: string; workspaceName: string | null; setupNeeded: boolean; businesses: SwitcherBusiness[]; currentId: string | null };

export function AppShell({
  children,
  account,
  aiReady,
  progress,
  setup,
}: {
  children: React.ReactNode;
  account: ShellAccount | null;
  aiReady: boolean;
  progress: Progress;
  /** The business hasn't finished or put off the six steps: their pages show one at a time, with no menu. */
  setup: boolean;
}) {
  const pathname = usePathname();
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const mobileOpen = mobileMenuPath === pathname;
  const [pendingBusiness, setPendingBusiness] = useState<SwitcherBusiness | null>(null);
  const [, startSwitch] = useTransition();
  const inMore = MORE.some((item) => within(pathname, item.href));
  const [morePreference, setMorePreference] = useState<{ section: boolean; open: boolean } | null>(null);
  const moreOpen = morePreference?.section === inMore ? morePreference.open : inMore;
  const moreId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLDialogElement>(null);
  const close = () => setMobileMenuPath(null);

  useEffect(() => setMobileMenuPath(null), [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia("(width > 860px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileMenuPath(null); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const showSearch = useCallback(() => {
    drawerRef.current?.close();
    setMobileMenuPath(null);
    openSearch(searchRef.current);
  }, []);

  function pickBusiness(business: SwitcherBusiness, onResult: (error?: string) => void) {
    if (pendingBusiness) return;
    setPendingBusiness(business);
    startSwitch(async () => {
      let error: string | undefined;
      try {
        const result = await switchBusiness(business.id);
        if (!result.ok) error = result.error;
      } catch {
        error = "Couldn’t switch businesses. Try again.";
      }
      startSwitch(() => {
        setPendingBusiness(null);
        onResult(error);
        if (!error) close();
      });
    });
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (!pendingBusiness && (event.metaKey || event.ctrlKey) && !event.altKey && !event.isComposing && event.key.toLowerCase() === "k") {
        event.preventDefault();
        showSearch();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [pendingBusiness, showSearch]);

  const searchButton = (compact: boolean) => (
    <button type="button" className={compact ? "icon-button" : "workspace-search-trigger"} aria-label="Search Merismos" aria-haspopup="dialog" aria-controls="workspace-search" aria-keyshortcuts="Control+K Meta+K" onClick={showSearch}>
      <Icon name="search" size={17} />
      {compact ? null : <span>Search</span>}
    </button>
  );
  const search = <WorkspaceSearch key={account?.currentId ?? "no-business"} dialogRef={searchRef} canSearchFacts={Boolean(account?.currentId) && !account?.setupNeeded} />;
  const switchLoader = pendingBusiness && <WorkspaceLoader business={pendingBusiness.name} />;
  const setupStep = setup ? setupStepFor(pathname) : null;
  if (setupStep) return <><SetupShell step={setupStep} progress={progress} searchButton={searchButton(true)}><WorkspaceArtwork pathname={pathname} />{children}</SetupShell>{search}{switchLoader}</>;

  const workspaceName = account ? account.workspaceName ?? "Your workspace" : "Example workspace";
  const sidebarNotice = account?.setupNeeded ? (
    <p className="sidebar-alert"><Icon name="alert" size={15} /><span>The database isn&rsquo;t set up yet.</span></p>
  ) : !aiReady ? (
    <p className="sidebar-alert"><Icon name="alert" size={15} /><span>Showing examples. Add your AI key to see real results.</span></p>
  ) : null;

  const navigation = (mobile = false) => (
    <>
      {account && !account.setupNeeded && account.businesses.length > 0 ? (
        <BusinessSwitcher key={mobile ? String(mobileOpen) : "desktop"} businesses={account.businesses} currentId={account.currentId} pendingId={pendingBusiness?.id ?? null} onPick={pickBusiness} onDone={close} />
      ) : (
        <div className="workspace-name">
          <span className="workspace-monogram">{initials(workspaceName)}</span>
          <span className="workspace-copy">
            <strong>{workspaceName}</strong>
          </span>
        </div>
      )}
      {searchButton(false)}
      <nav className="main-nav" aria-label="Main menu">
        <NavLink href="/" label="Home" icon="gauge" active={pathname === "/"} close={close} />
        <NavLink href="/ads" label="Ads" icon="megaphone" active={pathname === "/ads"} close={close} />
        <NavLink href="/outreach" label="Outreach" icon="send" active={pathname === "/outreach"} close={close} />
        <NavLink href="/agent" label="Agent" icon="bot" active={pathname === "/agent"} close={close} />
        <NavLink href="/your-business" label="Your business" icon="book" active={BUSINESS_PATHS.includes(pathname)} close={close} />
        <button type="button" className={`nav-item nav-more${inMore && !moreOpen ? " active" : ""}`} aria-expanded={moreOpen} aria-controls={moreId + (mobile ? "-mobile" : "-desktop")} onClick={() => setMorePreference({ section: inMore, open: !moreOpen })}>
          <Icon name="grid" size={18} />
          <span>More</span>
          <span className="nav-more-chevron" aria-hidden="true"><Icon name={moreOpen ? "chevronDown" : "chevronRight"} size={15} /></span>
        </button>
        <div className="nav-more-list" id={moreId + (mobile ? "-mobile" : "-desktop")} hidden={!moreOpen}>
          {MORE.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} icon={item.icon} active={within(pathname, item.href)} close={close} />
          ))}
        </div>
        <span className="nav-divider" aria-hidden="true" />
        <NavLink href="/guide" label="Help" icon="help" active={pathname === "/guide" || pathname === "/planner"} close={close} />
      </nav>
      {mobile ? sidebarNotice : null}
    </>
  );

  const accountFooter = (mobile = false) => (
      <div className="sidebar-foot">
        {mobile ? null : sidebarNotice}
        {account ? (
          <>
            <div className="sidebar-user">
              <span className="avatar">{initials(account.email)}</span>
              <span><strong title={account.email}>{account.email}</strong><small>Signed in</small></span>
              {mobile ? (
                <form action={signOut}>
                  <PendingButton className="icon-button drawer-signout" aria-label="Sign out" title="Sign out" pendingLabel={<span className="sr-only">Signing out…</span>}><Icon name="logOut" size={19} /></PendingButton>
                </form>
              ) : null}
            </div>
            {mobile ? null : <form action={signOut}>
              <PendingButton className="sidebar-signout" pendingLabel="Signing out…"><Icon name="logOut" size={16} />Sign out</PendingButton>
            </form>}
          </>
        ) : (
          <div className="sidebar-user">
            <span className="avatar">EX</span>
            <span><strong>Example account</strong><small>Not signed in</small></span>
          </div>
        )}
      </div>
  );

  return (
    <>
      <div className="app-shell" inert={Boolean(pendingBusiness)}>
        <aside className="sidebar">
          <div className="sidebar-head"><Logo /></div>
          {navigation()}
          {accountFooter()}
        </aside>
        <WorkspaceDrawer dialogRef={drawerRef} open={mobileOpen} busy={Boolean(pendingBusiness)} onClose={close} footer={accountFooter(true)} status={mobileOpen ? switchLoader : null}>
          {navigation(true)}
        </WorkspaceDrawer>
        <main className="app-main">
          <div className="mobile-topbar">
            <button type="button" className="icon-button drawer-trigger" onClick={() => setMobileMenuPath(pathname)} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={mobileOpen} aria-controls="workspace-menu"><Icon name="menu" size={20} /><span>Menu</span></button>
            <Logo />
            {searchButton(true)}
          </div>
          {account?.setupNeeded ? (
            <div className="shell-notice strong" role="status">
              <Icon name="alert" size={15} />
              <span><strong>The database isn&rsquo;t set up yet.</strong> It sets itself up on the next deploy, or run <code>npm run db:migrate</code> on your computer.</span>
            </div>
          ) : null}
          <WorkspaceArtwork pathname={pathname} />
          {children}
        </main>
        {search}
      </div>
      {mobileOpen ? null : switchLoader}
    </>
  );
}

function NavLink({ href, label, icon, active, close }: { href: string; label: string; icon: IconName; active: boolean; close: () => void }) {
  const pathname = usePathname();
  const current = pathname === href;
  return (
    <WorkspaceLink href={href} className={active ? "nav-item active" : "nav-item"} onNavigate={current ? close : undefined} aria-current={active ? (current ? "page" : "location") : undefined}>
      <Icon name={icon} size={18} />
      <span>{label}</span>
    </WorkspaceLink>
  );
}
