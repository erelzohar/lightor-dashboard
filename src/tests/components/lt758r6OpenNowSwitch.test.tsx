import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionPanel from '../../components/siteEditor/SectionPanel';
import { hasOpeningHours } from '../../utils/openNow';

const { t } = vi.hoisted(() => ({ t: (k: string) => k }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'he' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ language: 'he', direction: 'rtl', isDarkMode: false }) }));
vi.mock('../../services/entitlementsApi', () => ({ fetchMyEntitlements: vi.fn(async () => null) }));

/**
 * LT-758 (round 6): the "open now" badge is the owner's switch in the top
 * menu's panel - off unless turned on, stored as components.navbar.openNow
 * (true, or absent), and only on a site with opening hours: without them it
 * stays off and says why, with the way to the hours page.
 */

type Config = { workingDays?: (string | null)[]; design: Record<string, unknown>; components: { navbar: Record<string, unknown> } };
const HOURS = [null, '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-17:00', '09:00-13:00', null];
const NO_HOURS: (string | null)[] = [null, null, null, null, null, null, null];
const NAVBAR = { visible: true, darkMode: true, languageSwitcher: false };

/** `workingDays` null: a site stored with no hours field at all. */
const site = (navbar: Record<string, unknown> = {}, workingDays: (string | null)[] | null = HOURS): Config => ({
  ...(workingDays ? { workingDays } : {}),
  design: { navbarStyle: 'floating' },
  components: { navbar: { ...NAVBAR, ...navbar } },
});

const panel = (config: Config, section = 'navbar') => {
  const onUpdate = vi.fn();
  render(
    <MemoryRouter>
      <SectionPanel config={config} section={section} sectionType={section} fields={[]} onUpdate={onUpdate} onSelectField={vi.fn()} />
    </MemoryRouter>
  );
  return onUpdate;
};
const badge = () => screen.getByRole('switch', { name: 'siteEditor.openNow.label' });
/** The draft after the switch's update (an updater, applied to the draft as it is then). */
const after = (onUpdate: ReturnType<typeof vi.fn>, config: Config): Config => {
  const next = onUpdate.mock.calls[onUpdate.mock.calls.length - 1][0];
  return typeof next === 'function' ? next(config) : next;
};

describe('the "open now" badge in the top menu\'s panel', () => {
  it('is off unless the owner turned it on, and says what it shows', () => {
    panel(site());
    expect(badge()).not.toBeChecked();
    expect(badge()).toBeEnabled();
    expect(screen.getByText('siteEditor.openNow.hint')).toBeInTheDocument();
  });

  it('turned on, the bar gets openNow: true and keeps its other switches', () => {
    const config = site();
    const onUpdate = panel(config);
    fireEvent.click(badge());
    expect(after(onUpdate, config).components.navbar).toEqual({ ...NAVBAR, openNow: true });
  });

  it('turned off, the field goes (absent = off)', () => {
    const config = site({ openNow: true });
    const onUpdate = panel(config);
    expect(badge()).toBeChecked();
    fireEvent.click(badge());
    const navbar = after(onUpdate, config).components.navbar;
    expect(navbar).toEqual(NAVBAR);
    expect(navbar).not.toHaveProperty('openNow');
  });

  it('without opening hours: off, disabled, the reason and the way to the hours', () => {
    const config = site({ openNow: true }, NO_HOURS);
    const onUpdate = panel(config);
    expect(badge()).toBeDisabled();
    expect(badge()).not.toBeChecked();
    expect(screen.getByText(/siteEditor\.sections\.reasons\.noHours/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'siteEditor.openNow.addHours' })).toHaveAttribute('href', '/schedule-vacations');
    fireEvent.click(badge());
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('a site with no hours field at all is a site without hours', () => {
    panel(site({}, null));
    expect(badge()).toBeDisabled();
  });

  it('not offered while the bar is hidden, nor in another section\'s panel', () => {
    panel(site({ visible: false }));
    expect(screen.queryByRole('switch', { name: 'siteEditor.openNow.label' })).toBeNull();
  });

  it("only the top menu's panel has it", () => {
    render(
      <MemoryRouter>
        <SectionPanel config={{ ...site(), components: { ...site().components, hero: { visible: true, title: 'Clay' } } }} section="hero" sectionType="hero" fields={[]} onUpdate={vi.fn()} onSelectField={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.queryByRole('switch', { name: 'siteEditor.openNow.label' })).toBeNull();
  });
});

describe('a site with opening hours, as the site reads them', () => {
  it('needs one day with a range', () => {
    expect(hasOpeningHours(HOURS)).toBe(true);
    expect(hasOpeningHours(['09:00-13:00,16:00-19:00'])).toBe(true);
    for (const days of [NO_HOURS, [], ['', 'soon'], undefined, null, 'Mon-Fri']) expect(hasOpeningHours(days)).toBe(false);
  });
});
