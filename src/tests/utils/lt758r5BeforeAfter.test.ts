import { describe, it, expect } from 'vitest';
import type { WebConfig } from '../../types';
import {
  MAX_PAIRS, SECTION_CATALOG, addGalleryPhoto, addSection, availabilityOf, cleanForSave, defaultInsertIndex, isGalleryBeforeAfter,
} from '../../utils/siteSections';
import { aiEditable, fieldInfo, sectionFieldsFromConfig } from '../../utils/editorFields';
import { SECTION_HINTS, optionLabel, sectionDef } from '../../utils/editorOptions';
import he from '../../i18n/locales/he.json';
import en from '../../i18n/locales/en.json';
import ar from '../../i18n/locales/ar.json';
import es from '../../i18n/locales/es.json';
import fr from '../../i18n/locales/fr.json';

/**
 * LT-758 (round 5): the before/after section in the editor - added from the
 * sections list with its own title and a first pair waiting for its pictures,
 * its fields named, and a save that sends only pairs with both pictures.
 */
const site = (over: Partial<WebConfig> = {}): WebConfig => ({
  _id: 'wc1',
  businessName: 'Salon',
  subDomain: 'salon',
  defaultLanguage: 'he',
  pallete: { colorPrimary: '#d71676' },
  appointmentTypes: [{ _id: 'svc1', name: 'Colour', price: '300', durationMS: '3600000' }],
  components: {
    hero: { visible: true, title: 'Hi', heroImageSrc: 'hero.webp' },
    portfolio: { visible: true, title: 'Work', description: 'd', items: [] },
    schedule: { title: 'Book', description: 'Pick a time' },
    contact: { visible: true, title: 'Contact', description: 'd' },
    footer: { visible: true, description: 'd' },
  },
  blocks: [
    { id: 'b1', type: 'hero', source: 'hero' },
    { id: 'b2', type: 'schedule', source: 'schedule' },
    { id: 'b3', type: 'contact', source: 'contact' },
    { id: 'b4', type: 'footer', source: 'footer' },
  ],
  ...over,
} as unknown as WebConfig);

const pair = (n: number, caption?: string) => ({ before: `${n}-before.webp`, after: `${n}-after.webp`, ...(caption ? { caption } : {}) });

describe('adding the section', () => {
  it('is offered in the pictures group, on any site, for photos the owner uploads', () => {
    expect(SECTION_CATALOG).toContainEqual({ type: 'beforeAfter', group: 'images' });
    // No gallery photos needed any more: its pictures are its own.
    expect(availabilityOf(site(), 'beforeAfter', 4)).toEqual({ ok: true, source: 'photos' });
    expect(availabilityOf(site(), 'beforeAfter', 16)).toEqual({ ok: false, reason: 'max' });
    expect(sectionDef('beforeAfter').label).toEqual({ he: 'לפני ואחרי', en: 'Before & after' });
    expect(optionLabel(SECTION_HINTS, 'beforeAfter', 'he')).toBe('תמונות לפני ואחרי של העבודה שלכם');
  });

  it("comes with a title in the site's language and a first pair waiting for its pictures, its panel open", () => {
    const at = defaultInsertIndex(['hero', 'schedule', 'contact', 'footer'], 'beforeAfter');
    expect(at).toBe(1);
    const added = addSection(site(), 'beforeAfter', at);
    expect(added.id).toBe('b5');
    expect(added.openPath).toBeNull();
    expect(added.config.blocks?.[1]).toEqual({ id: 'b5', type: 'beforeAfter', props: { title: 'לפני ואחרי', pairs: [{ before: '', after: '' }] } });
    // It does not switch the gallery on: its pictures are not the gallery's.
    expect(added.config.components).toEqual(site().components);
    const english = addSection(site({ defaultLanguage: 'en' }), 'beforeAfter', 1).config.blocks?.[1];
    expect(english?.props?.title).toBe('Before & after');
    expect(addSection(site({ defaultLanguage: 'ar' }), 'beforeAfter', 1).config.blocks?.[1].props?.title).toBe('قبل وبعد');
  });

  it("does not stand for the gallery: a photo uploaded for the gallery brings the gallery back beside it", () => {
    const withPairs = site({ blocks: [...site().blocks!.slice(0, 1), { id: 'b9', type: 'beforeAfter', props: { pairs: [pair(1)] } }, ...site().blocks!.slice(1)] });
    expect(addGalleryPhoto(withPairs, 'new.webp').blocks?.map((b) => b.type)).toContain('gallery');
    // One made before its own pairs shows the gallery's pictures, as it always did.
    const old = site({ blocks: [...site().blocks!.slice(0, 1), { id: 'b9', type: 'beforeAfter', source: 'portfolio' }, ...site().blocks!.slice(1)] });
    expect(addGalleryPhoto(old, 'new.webp').blocks?.map((b) => b.type)).not.toContain('gallery');
    expect(isGalleryBeforeAfter({ type: 'beforeAfter', source: 'portfolio' })).toBe(true);
    expect(isGalleryBeforeAfter({ type: 'beforeAfter', source: 'portfolio', props: { pairs: [] } })).toBe(false);
    expect(isGalleryBeforeAfter({ type: 'beforeAfter', props: { pairs: [pair(1)] } })).toBe(false);
  });
});

describe('its fields', () => {
  it('names each pair\'s two pictures and its one-line caption', () => {
    expect(fieldInfo('blocks.b5.props.pairs.0.before')).toEqual({ kind: 'image', label: 'beforeImage', n: 1, multiline: false, store: 'site' });
    expect(fieldInfo('blocks.b5.props.pairs.2.after')).toMatchObject({ kind: 'image', label: 'afterImage', n: 3 });
    expect(fieldInfo('blocks.b5.props.pairs.1.caption')).toMatchObject({ kind: 'text', label: 'pairCaption', n: 2, multiline: false, maxLength: 80 });
    expect(fieldInfo('blocks.b5.props.title')).toMatchObject({ label: 'blockTitle', maxLength: 120 });
  });

  it('hands the AI the title and the captions, never a picture', () => {
    expect(aiEditable('blocks.b5.props.title')).toBe(true);
    expect(aiEditable('blocks.b5.props.pairs.0.caption')).toBe(true);
    expect(aiEditable('blocks.b5.props.pairs.0.before')).toBe(false);
    expect(aiEditable('blocks.b5.props.pairs.0.after')).toBe(false);
  });

  it('reads them off the block when the site has not listed them', () => {
    const config = { blocks: [{ id: 'b5', type: 'beforeAfter', props: { title: 'Ours', pairs: [pair(1, 'Curls')] } }] };
    expect(sectionFieldsFromConfig(config, 'b5', 'beforeAfter')).toEqual([
      { path: 'blocks.b5.props.title', kind: 'text' },
      { path: 'blocks.b5.props.pairs.0.before', kind: 'image' },
      { path: 'blocks.b5.props.pairs.0.after', kind: 'image' },
      { path: 'blocks.b5.props.pairs.0.caption', kind: 'text' },
    ]);
  });

  it('has its words in the five languages', () => {
    const keys = ['title', 'pairs', 'pair', 'before', 'after', 'pick', 'caption', 'captionPlaceholder', 'add', 'remove', 'max', 'hint', 'incomplete', 'gallery'];
    for (const locale of [he, en, ar, es, fr] as unknown as { siteEditor: { beforeAfter: Record<string, string>; fields: Record<string, string> } }[]) {
      for (const key of keys) expect(locale.siteEditor.beforeAfter[key]).toBeTruthy();
      for (const key of ['beforeImage', 'afterImage', 'pairCaption']) expect(locale.siteEditor.fields[key]).toContain('{{n}}');
      expect(JSON.stringify(locale.siteEditor.beforeAfter)).not.toMatch(/\u2014/);
    }
  });
});

describe('a save', () => {
  const page = (block: Record<string, unknown>) => site({ blocks: [...site().blocks!.slice(0, 1), { id: 'b9', type: 'beforeAfter', ...block }, ...site().blocks!.slice(1)] });

  it('sends only the pairs with both pictures, three at most', () => {
    const c = page({ props: { title: 'Ours', pairs: [pair(1, 'Curls'), { before: '2-before.webp', after: '' }, { before: ' ', after: '3-after.webp' }, pair(4)] } });
    const out = cleanForSave(c);
    expect(out.blocks?.[1]).toEqual({ id: 'b9', type: 'beforeAfter', props: { title: 'Ours', pairs: [pair(1, 'Curls'), pair(4)] } });
    expect(MAX_PAIRS).toBe(3);
    const many = cleanForSave(page({ props: { pairs: [pair(1), pair(2), pair(3), pair(4)] } }));
    expect((many.blocks?.[1].props?.pairs as unknown[]).length).toBe(3);
  });

  it('leaves the section out when no pair has both pictures', () => {
    const out = cleanForSave(page({ props: { title: 'Ours', pairs: [{ before: '', after: '' }] } }));
    expect(out.blocks?.some((b) => b.type === 'beforeAfter')).toBe(false);
  });

  it('gives one made before its own pairs back its gallery pictures when its new pair has none', () => {
    const out = cleanForSave(page({ source: 'portfolio', props: { title: 'Ours', pairs: [{ before: '1-before.webp', after: '' }] } }));
    expect(out.blocks?.[1]).toEqual({ id: 'b9', type: 'beforeAfter', source: 'portfolio', props: { title: 'Ours' } });
  });

  it('changes nothing in complete pairs', () => {
    const c = page({ props: { pairs: [pair(1), pair(2)] } });
    expect(cleanForSave(c)).toBe(c);
  });
});
