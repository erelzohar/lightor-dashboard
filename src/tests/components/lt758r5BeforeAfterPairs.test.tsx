import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionPanel from '../../components/siteEditor/SectionPanel';

const { t } = vi.hoisted(() => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}#${o.n}` : k) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'he' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ language: 'he', direction: 'rtl', isDarkMode: false }) }));
vi.mock('../../services/entitlementsApi', () => ({ fetchMyEntitlements: vi.fn(async () => null) }));

type Block = { id: string; type: string; source?: string; props?: Record<string, unknown> };
type Config = { defaultLanguage: string; design: Record<string, unknown>; blocks: Block[]; components: Record<string, unknown> };

const site = (block: Block): Config => ({
  defaultLanguage: 'he',
  design: {},
  blocks: [{ id: 'b1', type: 'hero' }, block, { id: 'b3', type: 'footer' }],
  components: { hero: { visible: true, title: 'Salon' } },
});

/** The panel with a live config: every update lands, as the editor's draft does. */
const panel = (block: Block) => {
  let config = site(block);
  const onSelectField = vi.fn();
  const onUpdate = vi.fn((next: Config | ((prev: Config) => Config)) => {
    config = typeof next === 'function' ? next(config) : next;
    view.rerender(ui());
  });
  const ui = () => (
    <MemoryRouter>
      <SectionPanel config={config} section="b5" sectionType="beforeAfter" fields={[{ path: 'blocks.b5.props.title', kind: 'text' }]} onUpdate={onUpdate} onSelectField={onSelectField} />
    </MemoryRouter>
  );
  const view = render(ui());
  return { onUpdate, onSelectField, now: () => config.blocks[1] };
};

const pair = (n: number, caption?: string) => ({ before: `${n}-before.webp`, after: `${n}-after.webp`, ...(caption ? { caption } : {}) });

/** LT-758 (round 5): the before/after section's panel - its title and its pairs. */
describe("the before/after section's panel", () => {
  it('edits the title, the site naming it in its language when left empty', () => {
    const { now } = panel({ id: 'b5', type: 'beforeAfter', props: { title: 'לפני ואחרי', pairs: [{ before: '', after: '' }] } });
    const title = screen.getByLabelText('siteEditor.beforeAfter.title') as HTMLInputElement;
    expect(title.value).toBe('לפני ואחרי');
    expect(title.placeholder).toBe('לפני ואחרי');
    expect(title.maxLength).toBe(120);
    fireEvent.change(title, { target: { value: 'החלקות אחרונות' } });
    expect(now().props?.title).toBe('החלקות אחרונות');
  });

  it("opens each picture's own panel, before and after, and shows one already picked", () => {
    const { onSelectField } = panel({ id: 'b5', type: 'beforeAfter', props: { pairs: [{ before: '1-before.webp', after: '' }] } });
    fireEvent.click(screen.getByTestId('pair-0-after'));
    expect(onSelectField).toHaveBeenCalledWith({ path: 'blocks.b5.props.pairs.0.after', kind: 'image' });
    fireEvent.click(screen.getByTestId('pair-0-before'));
    expect(onSelectField).toHaveBeenLastCalledWith({ path: 'blocks.b5.props.pairs.0.before', kind: 'image' });
    expect(screen.getByTestId('pair-0-before').querySelector('img')?.getAttribute('src')).toContain('1-before.webp');
    expect(screen.getByTestId('pair-0-after').textContent).toContain('siteEditor.beforeAfter.pick');
    // A pair without both pictures says it will not show.
    expect(within(screen.getByTestId('pair-0')).getByText('siteEditor.beforeAfter.incomplete')).toBeInTheDocument();
  });

  it('writes a caption, one line at most 80 long', () => {
    const { now } = panel({ id: 'b5', type: 'beforeAfter', props: { pairs: [pair(1)] } });
    const caption = document.getElementById('pair-0-caption') as HTMLInputElement;
    expect(caption.maxLength).toBe(80);
    fireEvent.change(caption, { target: { value: 'צבע והחלקה' } });
    expect(now().props?.pairs).toEqual([{ ...pair(1), caption: 'צבע והחלקה' }]);
  });

  it('adds pairs up to three, and removes any but the last one left', () => {
    const { now } = panel({ id: 'b5', type: 'beforeAfter', props: { pairs: [pair(1)] } });
    const remove = () => screen.getAllByRole('button', { name: /siteEditor\.beforeAfter\.remove/ });
    expect(remove()[0]).toBeDisabled();
    fireEvent.click(screen.getByTestId('add-pair'));
    fireEvent.click(screen.getByTestId('add-pair'));
    expect(now().props?.pairs).toEqual([pair(1), { before: '', after: '' }, { before: '', after: '' }]);
    expect(screen.getByTestId('add-pair')).toBeDisabled();
    expect(screen.getByText('siteEditor.beforeAfter.max')).toBeInTheDocument();
    expect(remove()).toHaveLength(3);
    fireEvent.click(remove()[1]);
    expect(now().props?.pairs).toEqual([pair(1), { before: '', after: '' }]);
    expect(screen.getByTestId('add-pair')).not.toBeDisabled();
  });

  it("lists its pairs instead of the section's generic fields", () => {
    panel({ id: 'b5', type: 'beforeAfter', props: { pairs: [pair(1)] } });
    expect(screen.getByTestId('before-after-pairs')).toBeInTheDocument();
    expect(screen.queryByText('siteEditor.section.fields')).toBeNull();
  });

  it('says one made before its own pairs shows the gallery, and takes the first pair of its own', () => {
    const { now } = panel({ id: 'b5', type: 'beforeAfter', source: 'portfolio' });
    expect(screen.getByTestId('before-after-gallery').textContent).toBe('siteEditor.beforeAfter.gallery');
    expect(screen.queryByTestId('pair-0')).toBeNull();
    fireEvent.click(screen.getByTestId('add-pair'));
    expect(now()).toEqual({ id: 'b5', type: 'beforeAfter', source: 'portfolio', props: { pairs: [{ before: '', after: '' }] } });
    expect(screen.getByTestId('pair-0')).toBeInTheDocument();
  });
});
