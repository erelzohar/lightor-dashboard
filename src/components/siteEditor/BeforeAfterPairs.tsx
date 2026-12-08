import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { setAt, type BlockLike } from '../../utils/editorPaths';
import { MAX_PAIRS, siteTitle } from '../../utils/siteSections';
import { resolveImage } from '../../utils/images';
import type { SiteField } from '../../hooks/usePreviewBridge';
import type { WebConfig } from '../../types';

/** The server keeps a caption to one line and the title to a heading (lightor-back utils/beforeAfter). */
export const CAPTION_MAX = 80;
export const TITLE_MAX = 120;

type Pair = { before?: string; after?: string; caption?: string };

interface BeforeAfterPairsProps<T> {
  config: T;
  block: BlockLike;
  /** A value, or an updater for answers that land late (LT-315); a merge key keeps typing one undo step. */
  onUpdate: (next: T | ((prev: T) => T), mergeKey?: string) => void;
  /** A picture opens its own panel: upload one, pick one the site has, or make one with AI. */
  onSelectField: (field: SiteField) => void;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const input =
  'w-full rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-gray-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30';

/**
 * LT-758 (round 5): the before/after section's own words and pictures - its
 * title, and one to three pairs, each two pictures of the same thing and an
 * optional one-line caption. A picture opens the editor's own picture panel
 * (upload, the site's pictures, AI), where "back" returns here. A pair is
 * added and removed here, three at most, never the last one (the section's
 * own button removes the section). A section made before its own pairs shows
 * the gallery's first two pictures until a pair of the owner's is added.
 */
function BeforeAfterPairs<T>({ config, block, onUpdate, onSelectField }: BeforeAfterPairsProps<T>) {
  const { t } = useTranslation();
  const base = `blocks.${block.id}.props`;
  const props = (block.props ?? {}) as Record<string, unknown>;
  const own = Array.isArray(props.pairs);
  const pairs = (own ? (props.pairs as unknown[]) : []).map((p) => (p && typeof p === 'object' ? (p as Pair) : {}));
  const setPairs = (next: Pair[]) => onUpdate((prev) => setAt(prev, `${base}.pairs`, next));
  const placeholder = siteTitle(config as unknown as WebConfig, 'beforeAfter');

  const picture = (i: number, side: 'before' | 'after') => {
    const url = str(pairs[i]?.[side]);
    const label = t(`siteEditor.beforeAfter.${side}`);
    return (
      <button
        type="button"
        onClick={() => onSelectField({ path: `${base}.pairs.${i}.${side}`, kind: 'image' })}
        className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-800 text-start hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
        aria-label={`${t('siteEditor.beforeAfter.pair', { n: i + 1 })}: ${label}${url ? '' : ` - ${t('siteEditor.beforeAfter.pick')}`}`}
        data-testid={`pair-${i}-${side}`}
      >
        {url ? (
          <img src={resolveImage(url)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 border-2 border-dashed border-primary/30 rounded-xl text-xs font-medium text-primary">
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
            {t('siteEditor.beforeAfter.pick')}
          </span>
        )}
        <span className="absolute top-1.5 start-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 px-2 py-0.5 text-[11px] font-bold text-gray-800 dark:text-slate-100">{label}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4" data-testid="before-after-pairs">
      <div>
        <label htmlFor="before-after-title" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1.5">{t('siteEditor.beforeAfter.title')}</label>
        <input
          id="before-after-title"
          type="text"
          className={input}
          value={str(props.title)}
          placeholder={placeholder}
          maxLength={TITLE_MAX}
          onChange={(e) => onUpdate((prev) => setAt(prev, `${base}.title`, e.target.value), `${base}.title`)}
        />
      </div>

      <div>
        <p className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('siteEditor.beforeAfter.pairs')}</p>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{t('siteEditor.beforeAfter.hint')}</p>
      </div>

      {!own && <p className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-3 text-xs text-amber-800 dark:text-amber-200" data-testid="before-after-gallery">{t('siteEditor.beforeAfter.gallery')}</p>}

      {pairs.map((pair, i) => {
        const missing = !str(pair.before).trim() || !str(pair.after).trim();
        return (
          <div key={i} className="flex flex-col gap-2 rounded-2xl border border-gray-200 dark:border-slate-700 p-3" data-testid={`pair-${i}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">{t('siteEditor.beforeAfter.pair', { n: i + 1 })}</p>
              <button
                type="button"
                onClick={() => setPairs(pairs.filter((_, k) => k !== i))}
                disabled={pairs.length <= 1}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 disabled:hover:bg-transparent"
                aria-label={`${t('siteEditor.beforeAfter.remove')} (${t('siteEditor.beforeAfter.pair', { n: i + 1 })})`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t('siteEditor.beforeAfter.remove')}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {picture(i, 'before')}
              {picture(i, 'after')}
            </div>
            <label htmlFor={`pair-${i}-caption`} className="-mb-1 text-xs text-gray-500 dark:text-slate-400">{t('siteEditor.beforeAfter.caption')}</label>
            <input
              id={`pair-${i}-caption`}
              type="text"
              className={input}
              value={str(pair.caption)}
              placeholder={t('siteEditor.beforeAfter.captionPlaceholder')}
              maxLength={CAPTION_MAX}
              onChange={(e) => onUpdate((prev) => setAt(prev, `${base}.pairs.${i}.caption`, e.target.value), `${base}.pairs.${i}.caption`)}
            />
            {missing && <p className="text-xs text-amber-700 dark:text-amber-300">{t('siteEditor.beforeAfter.incomplete')}</p>}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => setPairs([...pairs, { before: '', after: '' }])}
        disabled={pairs.length >= MAX_PAIRS}
        className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/40 text-sm font-medium text-primary hover:bg-violet-50 dark:hover:bg-violet-900/20 disabled:opacity-50 disabled:hover:bg-transparent"
        data-testid="add-pair"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
        {t('siteEditor.beforeAfter.add')}
      </button>
      {pairs.length >= MAX_PAIRS && <p className="-mt-2 text-xs text-gray-500 dark:text-slate-400 text-center">{t('siteEditor.beforeAfter.max')}</p>}
    </div>
  );
}

export default BeforeAfterPairs;
