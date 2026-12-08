import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Select from '../ui/Select';
import { canOfferPurchases } from '../../lib/platform';
import { BUTTON_STYLES, FREE_DEFAULTS, buttonStylesFor, isPaidDesign, optionLabel } from '../../utils/editorOptions';
import { vocabLang } from './labels';
import { ButtonSample } from './ThemeSamples';
import { PaidMark, PaidNote } from './MotionPlan';

interface ButtonStyleSelectProps {
  id: string;
  label: string;
  /** The site's choice (`design.buttonStyle`); '' = as its style draws it. */
  value: string;
  /** The site's main colour, for the samples. */
  color: string;
  /**
   * The plan is without the paid designs (the free one): the running light and the rings show as the solid
   * button there. The panel that holds the list already asks for the plan (no second request).
   */
  held: boolean;
  /** LT-768: the page's opening as stored (heroLookOf): on a photo it draws an outline or a bare word solid. */
  heroLayout: string | undefined;
  onChange: (value: string) => void;
}

/**
 * The main button's design with a sample beside each name (LT-595): the same
 * list in the design tab and in the button's own panel (LT-693), both setting
 * the one `design.buttonStyle`. LT-758 (round 3): the running light and the
 * rings move by themselves, paid designs (LT-570): crowned; on a plan without
 * them (the free one) the site draws the solid button, so the box names that
 * one, and picking one of them changes nothing but shows where it is; in the
 * app (nothing is sold there, LT-130) that plan is not offered them.
 * LT-768 (Erel 2026-12-08): only the styles the opening draws: where the button
 * stands on a photo an outline or a bare word is the solid one, so those two are
 * not offered there, and a stored one shows as the solid button the site draws.
 * The stored value is left as it is (another opening draws it again).
 */
const ButtonStyleSelect = ({ id, label, value, color, held, heroLayout, onChange }: ButtonStyleSelectProps) => {
  const { t, i18n } = useTranslation();
  const lang = vocabLang(i18n.language);
  const sells = canOfferPurchases();
  const [asked, setAsked] = useState(false);
  const paid = (v: string) => isPaidDesign('button', v);
  // The opening the site draws: on the free plan a paid one gives way to the full picture (LT-570).
  const look = held && isPaidDesign('hero', heroLayout) ? FREE_DEFAULTS.hero : heroLayout;
  const drawn = buttonStylesFor(look);
  const known = (v: string) => Object.prototype.hasOwnProperty.call(BUTTON_STYLES, v);
  // As the site draws it: a paid one on the free plan, or one this opening draws solid, is the solid button.
  const shown = held && paid(value) ? FREE_DEFAULTS.button
    : known(value) && !drawn.includes(value) ? 'solid'
    : value;
  return (
    <div className="min-w-0">
      <Select
        id={id}
        label={label}
        value={shown}
        onChange={(e) => {
          if (held && paid(e.target.value)) return setAsked(true);
          setAsked(false);
          onChange(e.target.value);
        }}
        options={[
          { value: '', label: t('siteEditor.theme.byStyle') },
          ...drawn.filter((v) => !paid(v) || !held || sells).map((v) => {
            const name = optionLabel(BUTTON_STYLES, v, lang);
            return {
              value: v,
              text: name,
              selected: name,
              label: (
                <span className="flex min-w-0 items-center gap-2.5">
                  <ButtonSample style={v} color={color} />
                  <span className="truncate">{name}</span>
                  {paid(v) && <PaidMark on={false} />}
                </span>
              ),
            };
          }),
        ]}
      />
      {asked && (
        <div className="mt-2">
          <PaidNote />
        </div>
      )}
    </div>
  );
};

export default ButtonStyleSelect;
