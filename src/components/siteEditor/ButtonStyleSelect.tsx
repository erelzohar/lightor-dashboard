import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Select from '../ui/Select';
import { canOfferPurchases } from '../../lib/platform';
import { BUTTON_STYLES, FREE_DEFAULTS, isPaidDesign, optionLabel } from '../../utils/editorOptions';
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
 */
const ButtonStyleSelect = ({ id, label, value, color, held, onChange }: ButtonStyleSelectProps) => {
  const { t, i18n } = useTranslation();
  const lang = vocabLang(i18n.language);
  const sells = canOfferPurchases();
  const [asked, setAsked] = useState(false);
  const paid = (v: string) => isPaidDesign('button', v);
  const shown = held && paid(value) ? FREE_DEFAULTS.button : value;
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
          ...Object.keys(BUTTON_STYLES).filter((v) => !paid(v) || !held || sells).map((v) => {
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
