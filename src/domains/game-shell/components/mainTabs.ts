import type { ComponentType } from "react";
import {
  IconLayoutGrid,
  IconMap,
  IconPercentage,
  IconTarget,
  IconUsers,
} from "@tabler/icons-react";

type Breakpoint = "xs" | "sm" | "md" | "lg" | "xl";

type MainTabValue = "map" | "objectives" | "general" | "players" | "odds";

type MainTabConfig = {
  value: MainTabValue;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  visibleFrom?: Breakpoint;
  hideOnMobile?: boolean;
  /** Shown only to a player seated in a game that is not Fog of War. */
  seatedOnly?: boolean;
};

export const MAIN_TAB_CONFIGS: MainTabConfig[] = [
  {
    value: "map",
    label: "Map",
    Icon: IconMap,
    visibleFrom: "sm",
  },
  {
    value: "objectives",
    label: "Objectives",
    Icon: IconTarget,
    visibleFrom: "sm",
  },
  {
    value: "general",
    label: "General",
    Icon: IconLayoutGrid,
    visibleFrom: "sm",
  },
  {
    value: "players",
    label: "Player",
    Icon: IconUsers,
    visibleFrom: "sm",
  },
  {
    value: "odds",
    label: "Odds",
    Icon: IconPercentage,
    visibleFrom: "sm",
    seatedOnly: true,
  },
];
