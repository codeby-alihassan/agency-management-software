/** One help popup: the option's name as the app shows it, and 2–4 short lines in Roman Urdu. */
export interface HelpEntry {
  title: string
  text: string
}

export type HelpTexts = Record<string, HelpEntry>
