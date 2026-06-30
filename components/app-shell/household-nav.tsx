"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  HouseIcon,
  LayoutDashboardIcon,
  WalletIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { useActiveHousehold } from "@/lib/active-household-context";
import { useCanInActiveHousehold } from "@/lib/active-household-permissions";
import { PROPERTY_PERMISSION } from "@/lib/household-permission-strings";
import {
  ECONOMY_NAV_ITEMS,
  PROPERTY_NAV_ITEMS,
} from "@/lib/household-sections";

/** Collapsible nav groups; only one is expanded at a time. */
type NavSection = "economy" | "property";

/**
 * Middle sidebar section — the active household's contextual nav.
 *
 * Renders nothing when no household is active. The picker remains visible in
 * the header so the user can switch / create — they just don't see a
 * contextual nav until they pick or arrive inside a household.
 */
export function HouseholdNav() {
  const t = useTranslations("app.shell");
  const te = useTranslations("economy.shell.nav");
  const tp = useTranslations("property.shell.nav");
  const { activeHousehold } = useActiveHousehold();
  const pathname = usePathname();
  // Only one section is open at a time. `openSection` tracks the user's explicit
  // choice: `null` means "follow the active route" (so landing on a sub-page
  // reveals that section's nav), a concrete section is an explicit open, and
  // "none" is an explicit collapse that overrides the route default.
  const [openSection, setOpenSection] = useState<NavSection | "none" | null>(
    null,
  );
  // Override-aware read gate: a PlatformOverride admin isn't in `/my`, so a raw
  // permission lookup would hide the group from them — `useCanInActiveHousehold`
  // grants them through (see lib/active-household-permissions.ts).
  const canReadProperty = useCanInActiveHousehold(PROPERTY_PERMISSION.Read);

  const overviewHref = activeHousehold ? `/app/h/${activeHousehold.slug}` : "";
  const economyHref = `${overviewHref}/economy`;
  const isEconomyRoute =
    pathname === economyHref || pathname.startsWith(`${economyHref}/`);
  const propertyHref = `${overviewHref}/property`;
  const isPropertyRoute =
    pathname === propertyHref || pathname.startsWith(`${propertyHref}/`);

  // Derived (not an effect) so it's hydration-safe and never flashes. When the
  // user hasn't toggled anything (`openSection === null`), the active route's
  // section is shown; otherwise the user's explicit choice wins. Only one
  // section can be expanded at once.
  const activeSection: NavSection | null = isEconomyRoute
    ? "economy"
    : isPropertyRoute
      ? "property"
      : null;
  const effectiveSection = openSection ?? activeSection;
  const economyExpanded = effectiveSection === "economy";
  const propertyExpanded = effectiveSection === "property";

  // Toggle the arrow: collapse if this section is already the open one,
  // otherwise open it (which collapses whichever other section was open).
  const toggleSection = (section: NavSection) =>
    setOpenSection((prev) => {
      const current = prev ?? activeSection;
      return current === section ? "none" : section;
    });

  if (!activeHousehold) return null;

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t("orgNavLabel")}</SidebarGroupLabel>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            isActive={pathname === overviewHref}
            tooltip={t("orgOverview")}
            render={<Link href={overviewHref} />}
          >
            <LayoutDashboardIcon />
            <span>{t("orgOverview")}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton
            type="button"
            isActive={isEconomyRoute}
            tooltip={t("orgEconomy")}
            aria-expanded={economyExpanded}
            onClick={() => toggleSection("economy")}
          >
            <WalletIcon />
            <span>{t("orgEconomy")}</span>
            {economyExpanded ? (
              <ChevronDownIcon className="ml-auto" />
            ) : (
              <ChevronRightIcon className="ml-auto" />
            )}
          </SidebarMenuButton>
          {economyExpanded ? (
            <SidebarMenuSub>
              {ECONOMY_NAV_ITEMS.map((item) => {
                // An empty path is the section root (the overview). Match it
                // exactly so it isn't flagged active on every sub-route.
                const href = item.path
                  ? `${economyHref}/${item.path}`
                  : economyHref;
                const active = item.path
                  ? pathname === href || pathname.startsWith(`${href}/`)
                  : pathname === href;

                return (
                  <SidebarMenuSubItem key={item.key}>
                    <SidebarMenuSubButton
                      isActive={active}
                      render={<Link href={href} />}
                    >
                      <span>{te(item.key)}</span>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                );
              })}
            </SidebarMenuSub>
          ) : null}
        </SidebarMenuItem>
        {canReadProperty ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              isActive={isPropertyRoute}
              tooltip={t("orgProperty")}
              aria-expanded={propertyExpanded}
              onClick={() => toggleSection("property")}
            >
              <HouseIcon />
              <span>{t("orgProperty")}</span>
              {propertyExpanded ? (
                <ChevronDownIcon className="ml-auto" />
              ) : (
                <ChevronRightIcon className="ml-auto" />
              )}
            </SidebarMenuButton>
            {propertyExpanded ? (
              <SidebarMenuSub>
                {PROPERTY_NAV_ITEMS.map((item) => {
                  const href = `${propertyHref}/${item.path}`;
                  const active =
                    pathname === href || pathname.startsWith(`${href}/`);

                  return (
                    <SidebarMenuSubItem key={item.key}>
                      <SidebarMenuSubButton
                        isActive={active}
                        render={<Link href={href} />}
                      >
                        <span>{tp(item.key)}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  );
                })}
              </SidebarMenuSub>
            ) : null}
          </SidebarMenuItem>
        ) : null}
      </SidebarMenu>
    </SidebarGroup>
  );
}
