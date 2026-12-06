import { useSyncExternalStore } from 'react';

/**
 * LT-754: the site a visitor built in the app before having an account.
 *
 * The register's wizard (framed at /start) hands the app its draft when the
 * visitor taps "save my site"; the app keeps it while the visitor opens an
 * account (/join, /signup and its /handoff reload, /login), then hands it
 * back to the builder frame, which saves it (SiteBuilder). The draft is
 * opaque: it is stored and returned untouched (only `language` is read), and
 * never logged.
 *
 * Kept in memory and in localStorage (survives a reload and an app restart),
 * with the time it was kept; it lapses after 24 hours and is dropped once it
 * was saved or refused.
 */
const KEY = 'lightor.startDraft';
export const START_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

interface Held {
  at: number;
  draft: unknown;
}

let memory: Held | null | undefined;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

const read = (): Held | null => {
  if (memory === undefined) {
    try {
      const raw = localStorage.getItem(KEY);
      const parsed = raw ? (JSON.parse(raw) as Held) : null;
      memory = parsed && typeof parsed.at === 'number' && parsed.draft !== undefined ? parsed : null;
    } catch {
      memory = null;
    }
  }
  if (memory && Date.now() - memory.at > START_DRAFT_TTL_MS) {
    dropStartDraft();
    return null;
  }
  return memory;
};

/** The held draft, or null (none, or older than 24 hours). */
export const getStartDraft = (): unknown | null => read()?.draft ?? null;

/** The draft's language, the one field the app reads. */
export const startDraftLanguage = (): string | null => {
  const draft = getStartDraft() as { language?: unknown } | null;
  return draft && typeof draft.language === 'string' ? draft.language : null;
};

export const holdStartDraft = (draft: unknown): void => {
  memory = { at: Date.now(), draft };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Storage full or blocked: memory still carries it through this run.
  }
  notify();
};

export const dropStartDraft = (): void => {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to drop.
  }
  notify();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** True while a draft is held (re-renders when it is kept or dropped). */
export const useStartDraftHeld = (): boolean =>
  useSyncExternalStore(subscribe, () => getStartDraft() !== null, () => false);

/** Tests only: forget the in-memory copy, as a new app start would. */
export const resetStartDraftMemoryForTests = (): void => {
  memory = undefined;
};
