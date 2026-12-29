// Threads kept out of the inbox because another surface handles them. A rule names the plugin that created
// the thread, or the section it is filed in. Hidden threads go to the Hidden section, running ones first, and
// to Archived once archived.
import { z } from "zod";

export const hiddenRulesSchema = z.object({
  origins: z.array(z.string().min(1).max(200)).max(100),
  sections: z.array(z.string().min(1).max(200)).max(200),
});
export type HiddenRules = z.infer<typeof hiddenRulesSchema>;
export type HiddenKind = keyof HiddenRules;

export const NO_RULES: HiddenRules = { origins: [], sections: [] };

export function parseRules(stored: unknown): HiddenRules {
  const parsed = hiddenRulesSchema.safeParse(stored);
  if (!parsed.success) return NO_RULES;
  return { origins: [...new Set(parsed.data.origins)], sections: [...new Set(parsed.data.sections)] };
}

export function isHiddenThread(thread: { originPluginId: string | null; sectionId: string | null }, rules: HiddenRules): boolean {
  return (
    (thread.originPluginId !== null && rules.origins.includes(thread.originPluginId)) ||
    (thread.sectionId !== null && rules.sections.includes(thread.sectionId))
  );
}

export function setRule(rules: HiddenRules, kind: HiddenKind, id: string, hidden: boolean): HiddenRules {
  const rest = rules[kind].filter((existing) => existing !== id);
  return { ...rules, [kind]: hidden ? [...rest, id] : rest };
}
