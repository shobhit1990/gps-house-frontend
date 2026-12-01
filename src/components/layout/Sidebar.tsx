import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  Car,
  ChevronDown,
  ChevronRight,
  Contact,
  Database,
  Home,
  LogOut,
  Menu,
  MoonStar,
  MoreHorizontal,
  Settings,
  SunMedium,
  Video,
  type LucideIcon,
} from "lucide-react";
import logoGpsHouse from "@/assets/logo-gpshouse.png";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSelector } from "@/store/hooks";
import { selectMenus } from "@/store/slices/authSlice";
import { filterNavMenusByPermissions } from "@/lib/menuNav";

type NavChild = string | { label: string; children: string[] };
type NavMenu = { label: string; icon: LucideIcon; to?: string; children: NavChild[] };

const navMenus: NavMenu[] = [
  { label: "Home", icon: Home, children: ["Dashboard", "Advance Dashboard", "Analytics Dashboard"] },
  { label: "Master", icon: Database, children: ["Owners", "Roles", "Device Type", "Geo Type", "Driver License",  "Expense Type"] },
  { label: "Vehicles", icon: Car, children: ["Vehicles", "Devices", "Transporter", { label: "Manage Technician", children: ["Technician List", "JobSheet"] }, "Client", { label: "User Groups", children: ["User", "Group"] }, "Vehicle Detail", "Driver Detail", "Geofence", "Payment Detail", "Enquiry", "Device Inventory"] },
  { label: "Reports", icon: BarChart3, children: ["Coin Banking", "Distance Report", "Driver Assignment Report", "Expense Report", "Geofence Report", "Google Map Api Record", "Idle Summary Report", "POI Report", "Register Mobile Report", "Ride Report", "Send Command Logs", "Sensor Report", "Sim Tracking Report", "Speed vs Distance", "Status Report", "Stoppage Summary Report", "Subscription Changed Report", "Subscription Expired Report", "Travel Summary Report", "Vehicle Log Report"] },
  { label: "Alerts", icon: Bell, children: ["Add Alerts", "Notification List", "Service & Maintenance", "Parked Scheduler", "Announcement"] },
  { label: "Settings", icon: Settings, to: "/settings", children: [] },
  { label: "Support", icon: Video, children: ["Raise Ticket", "Answer Tickets", "Policy", "Contact"] },
  { label: "Access Management", icon: Contact, children: ["User Permissions", "Role Permissions"] },
];

/** Route for each leaf menu entry, keyed by its path of labels ("Menu/Child" or "Menu/Child/SubChild"). */
const menuRoutes: Record<string, string> = {
  "Home/Dashboard": "/dashboard",
  "Home/Advance Dashboard": "/advance-dashboard",
  "Home/Analytics Dashboard": "/analytics-dashboard",
  "Master/Owners": "/owners",
  "Master/Roles": "/roles",
  "Access Management/User Permissions": "/user-permissions",
  "Access Management/Role Permissions": "/role-permissions",
  "Master/Device Type": "/device-types",
  "Master/Geo Type": "/geo-types",
  "Master/Expense Type": "/expense-types",
  "Master/Driver License": "/driver-licenses",
  "Vehicles/Vehicles": "/vehicles",
  "Vehicles/Devices": "/devices",
  "Vehicles/Transporter": "/transporters",
  "Vehicles/Manage Technician/Technician List": "/technician-list",
  "Vehicles/Manage Technician/JobSheet": "/job-sheet",
  "Vehicles/Client": "/clients",
  "Vehicles/User Groups/User": "/users",
  "Vehicles/User Groups/Group": "/groups",
  "Vehicles/Vehicle Detail": "/vehicle-details",
  "Vehicles/Driver Detail": "/driver-details",
  "Vehicles/Geofence": "/geofence",
  "Vehicles/Payment Detail": "/payment",
  "Vehicles/Enquiry": "/enquiry",
  "Vehicles/Device Inventory": "/device-inventory",
  "Reports/Coin Banking": "/coin-banking",
  "Reports/Distance Report": "/distance-report",
  "Reports/Driver Assignment Report": "/driver-assignment-report",
  "Reports/Expense Report": "/expense-report",
  "Reports/Geofence Report": "/geofence-report",
  "Reports/Idle Summary Report": "/idle-summary-report",
  "Reports/POI Report": "/poi-report",
  "Reports/Register Mobile Report": "/register-mobile-report",
  "Reports/Ride Report": "/ride-report",
  "Reports/Send Command Logs": "/send-command-logs",
  "Reports/Sensor Report": "/sensor-report",
  "Reports/Sim Tracking Report": "/sim-tracking-report",
  "Reports/Speed vs Distance": "/speed-vs-distance",
  "Reports/Status Report": "/status-report",
  "Reports/Stoppage Summary Report": "/stoppage-summary-report",
  "Reports/Subscription Changed Report": "/subscription-changed-report",
  "Reports/Subscription Expired Report": "/subscription-expired-report",
  "Reports/Travel Summary Report": "/travel-summary-report",
  "Reports/Vehicle Log Report": "/vehicle-log-report",
  "Alerts/Add Alerts": "/add-alerts",
  "Alerts/Notification List": "/notification-list",
  "Alerts/Service & Maintenance": "/service-maintenance",
  "Alerts/Parked Scheduler": "/parked-scheduler",
  "Alerts/Announcement": "/announcement",
  "Support/Raise Ticket": "/raise-ticket",
  "Support/Answer Tickets": "/answer-tickets",
  "Support/Policy": "/policy",
  "Support/Contact": "/contact",
};

const routeFor = (...labels: string[]) => menuRoutes[labels.join("/")];

/** True when the current page belongs to this top-level menu. */
const menuContainsPath = (menu: NavMenu, pathname: string) =>
  menu.to === pathname ||
  Object.entries(menuRoutes).some(([key, route]) => route === pathname && key.startsWith(`${menu.label}/`));

const MORE_MENU = "__more__";
const NAV_GAP = 4; // matches gap-1 on the menu lists

const topButtonClass = (highlighted: boolean) =>
  `flex h-10 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition sm:px-3 ${
    highlighted
      ? "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-300/[0.09] dark:text-cyan-100"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.05] dark:hover:text-white"
  }`;

const dropdownItemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs text-slate-600 transition hover:bg-cyan-500/10 hover:text-cyan-700 dark:text-slate-300 dark:hover:bg-cyan-300/[0.08] dark:hover:text-cyan-100";

const mobileItemClass = (active: boolean) =>
  `flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition ${
    active
      ? "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-300/[0.09] dark:text-cyan-100"
      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.05]"
  }`;

function TopButtonContent({ item }: { item: NavMenu }) {
  const Icon = item.icon;
  return (
    <>
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
      <span>{item.label}</span>
      {item.children.length > 0 && <ChevronDown className="h-3 w-3 text-slate-500" />}
    </>
  );
}

export function Sidebar({ onLogout }: { onLogout: () => void }) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [activeNested, setActiveNested] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>(null);
  const [mobileNested, setMobileNested] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLUListElement>(null);
  // Sidebar items are hardcoded here. API `/menu/sidebar` is only used as an
  // optional permission filter — if it hides a whole section (e.g. Master),
  // fall back to the full hardcoded list so new pages stay reachable.
  const authMenus = useSelector(selectMenus);
  const allowedMenus = useMemo(() => {
    const filtered = filterNavMenusByPermissions(navMenus, authMenus, routeFor);
    const hasMaster = filtered.some((menu) => menu.label === "Master");
    if (!authMenus.length || hasMaster) return filtered;
    return navMenus;
  }, [authMenus]);
  const [visibleCount, setVisibleCount] = useState(allowedMenus.length);

  // Show as many top-level menus as fit on one line; the rest go into the "More" menu.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = measureRef.current;
    if (!nav || !measure) return;

    const calculate = () => {
      const available = nav.clientWidth;
      const items = Array.from(measure.children) as HTMLElement[];
      const moreWidth = items[items.length - 1].offsetWidth;
      const widths = items.slice(0, -1).map((element) => element.offsetWidth);
      const totalWidth = widths.reduce((sum, width) => sum + width, 0) + NAV_GAP * (widths.length - 1);
      if (totalWidth <= available) {
        setVisibleCount(widths.length);
        return;
      }
      let used = moreWidth;
      let count = 0;
      for (const width of widths) {
        if (used + NAV_GAP + width > available) break;
        used += NAV_GAP + width;
        count += 1;
      }
      setVisibleCount(count);
    };

    calculate();
    const observer = new ResizeObserver(calculate);
    observer.observe(nav);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [allowedMenus]);

  const visibleMenus = allowedMenus.slice(0, visibleCount);
  const overflowMenus = allowedMenus.slice(visibleCount);
  const isMoreOpen = activeMenu === MORE_MENU;
  const isMoreActive = overflowMenus.some((menu) => menuContainsPath(menu, location.pathname));

  const goTo = (route?: string) => {
    if (!route) return;
    navigate(route);
    setActiveMenu(null);
    setActiveNested(null);
    setMobileOpen(false);
    setMobileExpanded(null);
    setMobileNested(null);
  };

  const toggleMobileSection = (label: string) => {
    setMobileExpanded((current) => (current === label ? null : label));
    setMobileNested(null);
  };

  return (
    <header className="sticky top-0 z-[750] border-b border-slate-200/80 bg-white/80 px-3 shadow-[0_2px_18px_rgba(15,23,42,0.06)] backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#050d22]/95 dark:shadow-none sm:px-6 lg:px-7">
      <div className="mx-auto flex min-h-[64px] max-w-[1900px] items-center gap-2 sm:min-h-[76px] sm:gap-4">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setMobileOpen(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-cyan-200 hover:bg-cyan-50 hover:text-cyan-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300 dark:hover:border-cyan-200/20 dark:hover:bg-cyan-200/[0.06] dark:hover:text-cyan-100 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <a href="#overview" className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-2.5" aria-label="GPS Fleet home">
          <img
            src={logoGpsHouse}
            alt="GPS House"
            className="h-8 w-8 rounded-xl object-contain sm:h-9 sm:w-9"
          />
          <span className="hidden items-center gap-2.5 sm:flex">
            <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">GPS</span>
          </span>
        </a>

        <nav ref={navRef} aria-label="Main navigation" className="relative hidden min-w-0 flex-1 lg:block">
          {/* Off-screen copy of every menu button, used only to measure widths. */}
          <ul ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex gap-1">
            {allowedMenus.map((item) => (
              <li key={item.label} className="shrink-0">
                <span className={topButtonClass(false)}>
                  <TopButtonContent item={item} />
                </span>
              </li>
            ))}
            <li className="shrink-0">
              <span className={topButtonClass(false)}>
                <MoreHorizontal className="h-4 w-4 shrink-0" />
                <span>More</span>
                <ChevronDown className="h-3 w-3" />
              </span>
            </li>
          </ul>

          <ul className="flex flex-nowrap items-center gap-1">
            {visibleMenus.map((item) => {
              const hasDropdown = item.children.length > 0;
              const isActive = menuContainsPath(item, location.pathname);
              const isOpen = hasDropdown && activeMenu === item.label;

              return (
                <li
                  key={item.label}
                  className={`relative shrink-0 ${isOpen ? "z-[700]" : "z-0"}`}
                  onMouseEnter={() => {
                    if (!hasDropdown) return;
                    setActiveMenu(item.label);
                    setActiveNested(null);
                  }}
                  onMouseLeave={() => {
                    setActiveMenu(null);
                    setActiveNested(null);
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={hasDropdown ? isOpen : undefined}
                    aria-haspopup={hasDropdown ? "menu" : undefined}
                    onClick={() => {
                      if (item.to) {
                        goTo(item.to);
                        return;
                      }
                      setActiveMenu(isOpen ? null : item.label);
                      setActiveNested(null);
                    }}
                    className={topButtonClass(isOpen || isActive)}
                  >
                    <TopButtonContent item={item} />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full z-[710] min-w-[210px] pt-2">
                      <div className="max-h-[min(70vh,420px)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.08)] dark:border-white/[0.10] dark:bg-[#0a1630] dark:shadow-[0_18px_40px_rgba(0,0,0,0.4)]">
                        {item.children.map((child) => {
                          if (typeof child === "string") {
                            return (
                              <button
                                key={child}
                                type="button"
                                role="menuitem"
                                onClick={() => goTo(routeFor(item.label, child))}
                                className={dropdownItemClass}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300/65" />
                                <span className="flex-1">{child}</span>
                              </button>
                            );
                          }

                          const nestedOpen = activeNested === child.label;
                          return (
                            <div key={child.label} className="relative">
                              <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={nestedOpen}
                                onClick={() => setActiveNested(nestedOpen ? null : child.label)}
                                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                                  nestedOpen
                                    ? "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-300/[0.08] dark:text-cyan-100"
                                    : "text-slate-600 hover:bg-cyan-500/10 hover:text-cyan-700 dark:text-slate-300 dark:hover:bg-cyan-300/[0.08] dark:hover:text-cyan-100"
                                }`}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300/65" />
                                <span className="flex-1">{child.label}</span>
                                <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition ${nestedOpen ? "rotate-180" : ""}`} />
                              </button>
                              {nestedOpen && (
                                <div className="mt-0.5 rounded-lg border border-slate-100 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-white/[0.03]">
                                  {child.children.map((subChild) => (
                                    <button
                                      key={subChild}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => goTo(routeFor(item.label, child.label, subChild))}
                                      className={`${dropdownItemClass} pl-5`}
                                    >
                                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
                                      {subChild}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}

            {overflowMenus.length > 0 && (
              <li
                className={`relative shrink-0 ${isMoreOpen ? "z-[700]" : "z-0"}`}
                onMouseEnter={() => {
                  setActiveMenu(MORE_MENU);
                  setActiveNested(null);
                }}
                onMouseLeave={() => {
                  setActiveMenu(null);
                  setActiveNested(null);
                }}
              >
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={isMoreOpen}
                  onClick={() => setActiveMenu(isMoreOpen ? null : MORE_MENU)}
                  className={topButtonClass(isMoreOpen || isMoreActive)}
                >
                  <MoreHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                  <span>More</span>
                  <ChevronDown className="h-3 w-3 text-slate-500" />
                </button>

                {isMoreOpen && (
                  <div className="absolute left-0 top-full z-[710] w-[240px] pt-2">
                    <div role="menu" className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.08)] dark:border-white/[0.10] dark:bg-[#0a1630] dark:shadow-[0_18px_40px_rgba(0,0,0,0.4)]">
                      {overflowMenus.map((menu) => {
                        const Icon = menu.icon;
                        if (menu.to) {
                          return (
                            <button key={menu.label} type="button" role="menuitem" onClick={() => goTo(menu.to)} className={`${dropdownItemClass} font-semibold`}>
                              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                              {menu.label}
                            </button>
                          );
                        }
                        return (
                          <div key={menu.label} role="group" aria-label={menu.label} className="border-t border-slate-100 pt-1 first:border-t-0 first:pt-0 dark:border-white/[0.06]">
                            <p className="flex items-center gap-2 px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                              <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                              {menu.label}
                            </p>
                            {menu.children.map((child) => {
                              if (typeof child === "string") {
                                return (
                                  <button key={child} type="button" role="menuitem" onClick={() => goTo(routeFor(menu.label, child))} className={dropdownItemClass}>
                                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-300/65" />
                                    {child}
                                  </button>
                                );
                              }

                              const nestedOpen = activeNested === child.label;
                              return (
                                <div key={child.label}>
                                  <button
                                    type="button"
                                    aria-haspopup="menu"
                                    aria-expanded={nestedOpen}
                                    onClick={() => setActiveNested(nestedOpen ? null : child.label)}
                                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                                      nestedOpen
                                        ? "bg-cyan-500/10 text-cyan-700 dark:bg-cyan-300/[0.08] dark:text-cyan-100"
                                        : "text-slate-600 hover:bg-cyan-500/10 hover:text-cyan-700 dark:text-slate-300 dark:hover:bg-cyan-300/[0.08] dark:hover:text-cyan-100"
                                    }`}
                                  >
                                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-300/65" />
                                    <span className="flex-1">{child.label}</span>
                                    <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition ${nestedOpen ? "rotate-180" : ""}`} />
                                  </button>
                                  {nestedOpen && (
                                    <div className="mt-0.5 rounded-lg border border-slate-100 bg-slate-50/80 p-1 dark:border-white/[0.06] dark:bg-white/[0.03]">
                                      {child.children.map((subChild) => (
                                        <button
                                          key={subChild}
                                          type="button"
                                          role="menuitem"
                                          onClick={() => goTo(routeFor(menu.label, child.label, subChild))}
                                          className={`${dropdownItemClass} pl-5`}
                                        >
                                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
                                          {subChild}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </li>
            )}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-cyan-400/20 bg-gradient-to-r from-cyan-500/10 to-violet-500/10 px-3 py-1.5 text-[10px] font-medium text-cyan-700 dark:border-cyan-300/15 dark:from-cyan-300/[0.08] dark:to-violet-400/[0.08] dark:text-cyan-100 xl:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 shadow-[0_0_9px_rgba(34,211,238,0.7)] dark:bg-cyan-300 dark:shadow-[0_0_9px_rgba(103,232,249,0.8)]" />
            Monitoring workspace
          </span>
          <button
            type="button"
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-cyan-200 hover:bg-cyan-50 hover:text-cyan-700 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-400 dark:hover:border-cyan-200/20 dark:hover:bg-cyan-200/[0.06] dark:hover:text-cyan-100"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.7)] dark:bg-violet-300 dark:shadow-[0_0_8px_rgba(196,181,253,0.7)]" />
          </button>
          <button
            type="button"
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-600 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300 dark:hover:border-cyan-200/20 dark:hover:bg-cyan-200/[0.06] dark:hover:text-cyan-100"
          >
            {isDark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-white/[0.08] dark:bg-white/[0.035] dark:text-slate-300 dark:hover:border-rose-300/20 dark:hover:bg-rose-300/[0.07] dark:hover:text-rose-100 sm:px-3"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          overlayClassName="z-[760]"
          className="z-[770] flex h-full w-[min(100vw-2.5rem,22rem)] max-w-sm flex-col gap-0 border-slate-200 bg-white p-0 dark:border-white/[0.08] dark:bg-[#050d22]"
        >
          <SheetHeader className="border-b border-slate-200 px-4 py-4 text-left dark:border-white/[0.08]">
            <SheetTitle className="flex items-center gap-2.5 text-slate-900 dark:text-white">
              <img src={logoGpsHouse} alt="" className="h-8 w-8 rounded-lg object-contain" />
              <span className="text-sm font-semibold tracking-tight">GPS House</span>
            </SheetTitle>
          </SheetHeader>

          <nav aria-label="Mobile navigation" className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
            <ul className="space-y-1">
              {allowedMenus.map((item) => {
                const Icon = item.icon;
                const isSectionActive = menuContainsPath(item, location.pathname);
                const isExpanded = mobileExpanded === item.label;

                if (item.to && item.children.length === 0) {
                  return (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={() => goTo(item.to)}
                        className={mobileItemClass(isSectionActive)}
                      >
                        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                        <span className="flex-1 font-medium">{item.label}</span>
                      </button>
                    </li>
                  );
                }

                return (
                  <li key={item.label}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMobileSection(item.label)}
                      className={mobileItemClass(isSectionActive || isExpanded)}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      <span className="flex-1 font-medium">{item.label}</span>
                      <ChevronDown className={`h-4 w-4 text-slate-500 transition ${isExpanded ? "rotate-180" : ""}`} />
                    </button>

                    {isExpanded && (
                      <ul className="mt-1 space-y-0.5 border-l border-slate-200 pl-3 dark:border-white/[0.08]">
                        {item.children.map((child) => {
                          if (typeof child === "string") {
                            const route = routeFor(item.label, child);
                            return (
                              <li key={child}>
                                <button
                                  type="button"
                                  onClick={() => goTo(route)}
                                  className={mobileItemClass(location.pathname === route)}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
                                  <span>{child}</span>
                                </button>
                              </li>
                            );
                          }

                          const nestedOpen = mobileNested === child.label;
                          return (
                            <li key={child.label}>
                              <button
                                type="button"
                                aria-expanded={nestedOpen}
                                onClick={() => setMobileNested(nestedOpen ? null : child.label)}
                                className={mobileItemClass(nestedOpen)}
                              >
                                <span className="flex-1">{child.label}</span>
                                <ChevronRight className={`h-3.5 w-3.5 text-slate-500 transition ${nestedOpen ? "rotate-90" : ""}`} />
                              </button>
                              {nestedOpen && (
                                <ul className="mt-0.5 space-y-0.5 pl-3">
                                  {child.children.map((subChild) => {
                                    const route = routeFor(item.label, child.label, subChild);
                                    return (
                                      <li key={subChild}>
                                        <button
                                          type="button"
                                          onClick={() => goTo(route)}
                                          className={mobileItemClass(location.pathname === route)}
                                        >
                                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/80" />
                                          <span>{subChild}</span>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
