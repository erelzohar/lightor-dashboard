import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { canOfferPurchases } from '../../lib/platform';
import { FREE_DEFAULTS, HEADLINE_MOTIONS, PAID_HEADLINES, headlinesFor, isPaidDesign, optionLabel } from '../../utils/editorOptions';
import DesignChoices from './DesignChoices';
import { PaidNote, usePaidDesignsHeld } from './MotionPlan';
import { vocabLang } from './labels';

interface HeadlineChoicesProps {
  /** The site's choice (`design.headlineMotion`); absent = the plain title. */
  value: string | undefined;
  /** The opening as the site draws it: the pendulum draws none, the fan only the rotating line. */
  heroLayout: string | undefined;
  /** The plan is without the paid designs (the free one): the rotating line shows as the plain title there. */
  held: boolean;
  onChange: (value: string) => void;
}

/**
 * LT-758 (round 2, Erel's picks): how the opening's main title moves, a picture
 * of each (LT-595): the plain title, the rotating line (a paid design, crowned:
 * tapped on the free plan it is not put on the site, its note says where it is;
 * in the app that plan is not offered it), the marker and the words one by one.
 * The same list in the opening's own panel and in its title's (LT-693's way for
 * the main button), both setting the one `design.headlineMotion`. Nothing to
 * choose on an opening that draws its title as it is (the pendulum).
 */
const HeadlineChoices = ({ value, heroLayout, held, onChange }: HeadlineChoicesProps) => {
  const { t, i18n } = useTranslation();
  const lang = vocabLang(i18n.language);
  const sells = canOfferPurchases();
  const [asked, setAsked] = useState<string | null>(null);
  const paid = (v: string) => PAID_HEADLINES.includes(v);
  // The opening the site draws: on the free plan a paid one gives way to the full picture (LT-570).
  const look = held && isPaidDesign('hero', heroLayout) ? FREE_DEFAULTS.hero : heroLayout;
  const values = headlinesFor(look).filter((v) => !paid(v) || !held || sells);
  if (values.length < 2) return null;
  // As the site draws it: a paid one on the free plan, or one this opening does not draw, is the plain title.
  const stored = value ?? 'none';
  const current = (held && paid(stored)) || !values.includes(stored) ? 'none' : stored;
  return (
    <div data-testid="headline-section">
      <p className="text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">{t('siteEditor.section.headline')}</p>
      <DesignChoices
        name={t('siteEditor.section.headline')}
        group="headline"
        values={values}
        current={current}
        labelOf={(v) => optionLabel(HEADLINE_MOTIONS, v, lang)}
        marked={(v) => paid(v) && (!held || sells)}
        language={i18n.language || 'he'}
        onPick={(v) => {
          if (held && paid(v)) return setAsked(v);
          setAsked(null);
          onChange(v);
        }}
        testId="headline-choices"
      />
      {asked && (
        <div className="mt-2">
          <PaidNote />
        </div>
      )}
    </div>
  );
};

/** The title's own panel: the same list, the plan read here (the opening's panel passes the one it read). */
export const TitleHeadlineChoices = (props: Omit<HeadlineChoicesProps, 'held'>) => {
  const held = usePaidDesignsHeld();
  return <HeadlineChoices {...props} held={held} />;
};

export default HeadlineChoices;
