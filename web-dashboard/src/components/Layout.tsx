import { NavLink, useLocation } from 'react-router-dom';
import { Search, MessageSquare, Monitor, Menu, X, LogOut, User as UserIcon, MessagesSquare, ScanFace, UserCircle } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/auth';

interface LayoutProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/', icon: ScanFace, label: 'Faces' },
  { to: '/chat', icon: MessagesSquare, label: 'Chat' },
  { to: '/contacts', icon: UserCircle, label: 'Contacts' },
  { to: '/files', icon: Search, label: 'Files' },
  { to: '/history', icon: MessageSquare, label: 'History' },
  { to: '/system', icon: Monitor, label: 'System' },
];

export function Layout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();

  // Don't show layout on login/callback pages
  if (location.pathname === '/login' || location.pathname === '/callback') {
    return <>{children}</>;
  }

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* ── Desktop sidebar ── */}
      <aside className="hidden md:flex flex-col w-72 border-r border-border/60 bg-card/50 backdrop-blur-xl relative">
        {/* Subtle top-edge highlight */}
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent" />

        {/* Logo */}
        <div className="p-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center glow-primary-sm">
              <span className="text-primary font-bold text-sm" style={{ fontFamily: "'DM Sans', sans-serif" }}>Fr</span>
            </div>
            <div>
              <h1 className="text-2xl text-primary text-glow tracking-tight">Friday</h1>
              <p className="text-[11px] text-muted-foreground tracking-widest uppercase mt-0.5">Command Center</p>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className="mx-5 h-px bg-gradient-to-r from-border/80 via-border/40 to-transparent" />

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4">
          <p className="px-3 mb-2 text-[10px] font-medium text-muted-foreground/60 tracking-[0.15em] uppercase">Navigation</p>
          <ul className="space-y-0.5">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card">
        {/* Logo */}
        <div className="p-6 border-b border-border">
          <h1 className="text-2xl font-bold text-primary">alfr3d</h1>
          <p className="text-sm text-muted-foreground mt-1">Your AI companion</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4">
          <ul className="space-y-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 relative ${
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-primary rounded-r-full glow-primary-sm" />
                      )}
                      <item.icon className={`w-[18px] h-[18px] transition-colors ${isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'}`} />
                      <span className="text-[13px] font-medium" style={{ fontFamily: "'DM Sans', sans-serif" }}>{item.label}</span>
                    </>
                  )}
                    `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'hover:bg-secondary text-foreground'
                    }`
                  }
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* User section */}
        {isAuthenticated && user && (
          <div className="p-4 border-t border-border/40">
            <div className="flex items-center gap-3 px-2 py-1.5">
          <div className="p-4 border-t border-border">
            <div className="flex items-center gap-3 px-4 py-2">
              {user.picture ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  className="w-8 h-8 rounded-lg ring-1 ring-border/60"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                  className="w-8 h-8 rounded-full"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <UserIcon className="w-4 h-4 text-primary" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium truncate" style={{ fontFamily: "'DM Sans', sans-serif" }}>{user.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                <p className="text-sm font-medium truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full mt-2 flex items-center gap-2 px-3 py-2 text-[12px] text-muted-foreground hover:text-red-400 hover:bg-red-500/5 rounded-lg transition-all duration-200"
              style={{ fontFamily: "'DM Sans', sans-serif" }}
            >
              <LogOut className="w-3.5 h-3.5" />
              className="w-full mt-2 flex items-center gap-2 px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </aside>

      {/* ── Mobile header ── */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 glass-panel border-b border-border/40">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="text-primary font-bold text-[11px]" style={{ fontFamily: "'DM Sans', sans-serif" }}>Fr</span>
            </div>
            <h1 className="text-xl text-primary text-glow">Friday</h1>
          </div>
      {/* Mobile header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-card border-b border-border">
        <div className="flex items-center justify-between p-4">
          <h1 className="text-xl font-bold text-primary">alfr3d</h1>
          <div className="flex items-center gap-2">
            {isAuthenticated && user?.picture && (
              <img
                src={user.picture}
                alt={user.name}
                className="w-7 h-7 rounded-md ring-1 ring-border/60"
                className="w-8 h-8 rounded-full"
              />
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 hover:bg-secondary/50 rounded-md transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              className="p-2 hover:bg-secondary rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <nav className="px-3 py-3 border-t border-border/30 animate-fade-up">
            <ul className="space-y-0.5">
          <nav className="p-4 border-t border-border">
            <ul className="space-y-2">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 ${
                        isActive
                          ? 'bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                      }`
                    }
                  >
                    <item.icon className="w-[18px] h-[18px]" />
                    <span className="text-[13px] font-medium" style={{ fontFamily: "'DM Sans', sans-serif" }}>{item.label}</span>
                      `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'hover:bg-secondary text-foreground'
                      }`
                    }
                  >
                    <item.icon className="w-5 h-5" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>

            {/* Mobile user section */}
            {isAuthenticated && user && (
              <div className="mt-3 pt-3 border-t border-border/30">
                <div className="flex items-center gap-3 px-3 py-2">
              <div className="mt-4 pt-4 border-t border-border">
                <div className="flex items-center gap-3 px-4 py-2">
                  {user.picture ? (
                    <img
                      src={user.picture}
                      alt={user.name}
                      className="w-7 h-7 rounded-md ring-1 ring-border/60"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <UserIcon className="w-3.5 h-3.5 text-primary" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium truncate" style={{ fontFamily: "'DM Sans', sans-serif" }}>{user.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                      className="w-8 h-8 rounded-full"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                      <UserIcon className="w-4 h-4 text-primary" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full mt-1 flex items-center gap-2 px-3 py-2 text-[12px] text-red-400 hover:bg-red-500/5 rounded-lg transition-all"
                  style={{ fontFamily: "'DM Sans', sans-serif" }}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  className="w-full mt-2 flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </nav>
        )}
      </div>

      {/* ── Main content ── */}
      <main className="flex-1 md:overflow-auto relative">
        {/* Ambient background gradient */}
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/[0.02] rounded-full blur-[120px]" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-info/[0.015] rounded-full blur-[100px]" />
        </div>
        <div className="md:hidden h-14" /> {/* Spacer for mobile header */}
        <div className="relative z-10">
          {children}
        </div>
      </main>

      {/* ── Mobile bottom navigation ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 glass-panel border-t border-border/40 z-40">
      {/* Main content */}
      <main className="flex-1 md:overflow-auto">
        <div className="md:hidden h-16" /> {/* Spacer for mobile header */}
        {children}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border">
        <ul className="flex">
          {NAV_ITEMS.map((item) => (
            <li key={item.to} className="flex-1">
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2.5 transition-all duration-200 relative ${
                  `flex flex-col items-center gap-1 py-3 transition-colors ${
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-[2px] bg-primary rounded-b-full" />
                    )}
                    <item.icon className="w-[18px] h-[18px]" />
                    <span className="text-[10px] font-medium" style={{ fontFamily: "'DM Sans', sans-serif" }}>{item.label}</span>
                  </>
                )}
                <item.icon className="w-5 h-5" />
                <span className="text-xs">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
