import type { Lang } from "@/lib/i18n";
import type { Segment } from "@/lib/segments";
import type { LandingContent } from "./types";
import { couplesRu } from "./couples.ru";
import { couplesEn } from "./couples.en";
import { parentsRu } from "./parents.ru";
import { parentsEn } from "./parents.en";
import { birthdayRu } from "./birthday.ru";
import { birthdayEn } from "./birthday.en";
import { partnersRu } from "./partners.ru";
import { partnersEn } from "./partners.en";

const LANDINGS: Record<Segment, Record<Lang, LandingContent>> = {
  couples: { ru: couplesRu, en: couplesEn },
  parents: { ru: parentsRu, en: parentsEn },
  birthday: { ru: birthdayRu, en: birthdayEn },
  partners: { ru: partnersRu, en: partnersEn },
};

export function landing(segment: Segment, lang: Lang): LandingContent {
  return LANDINGS[segment][lang];
}

export type { LandingContent };
