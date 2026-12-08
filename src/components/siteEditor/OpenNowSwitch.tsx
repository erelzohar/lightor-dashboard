import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import ToggleSwitch from '../ui/ToggleSwitch';
import { useLeaveGuard } from '../../contexts/LeaveGuardContext';
import { getAt, setAt } from '../../utils/editorPaths';
import { hasOpeningHours } from '../../utils/openNow';

interface OpenNowSwitchProps<T> {
  config: T;
  /** A value, or an updater for answers that land late (LT-315). */
  onUpdate: (next: T | ((prev: T) => T)) => void;
}

/** Where the weekly opening hours are set. */
const HOURS_PAGE = '/schedule-vacations';

/**
 * LT-758 (round 6): the "open now" badge beside the business name in the top
 * menu (Erel's pick, off unless the owner turns it on): whether the business is
 * open now and until when, by its opening hours, which a tap opens into the
 * week. Stored as `components.navbar.openNow` (true, or absent = off). A site
 * without opening hours cannot show it: the switch stays off and says why,
 * with the way to the hours.
 */
function OpenNowSwitch<T>({ config, onUpdate }: OpenNowSwitchProps<T>) {
  const { t } = useTranslation();
  const { guardLinkClick } = useLeaveGuard();
  const hours = hasOpeningHours(getAt(config, 'workingDays'));
  const on = hours && getAt(config, 'components.navbar.openNow') === true;
  // On the draft as it is when the switch lands (LT-315); off leaves no trace of it.
  const turn = (next: boolean) =>
    onUpdate((prev) => {
      const { openNow: _before, ...navbar } = (getAt(prev, 'components.navbar') ?? {}) as Record<string, unknown>;
      return setAt(prev, 'components.navbar', next ? { ...navbar, openNow: true } : navbar);
    });

  return (
    <div className="flex items-start justify-between gap-4" data-testid="open-now-switch">
      <div className="min-w-0">
        <p className={`text-sm font-medium text-gray-700 dark:text-slate-300 ${hours ? '' : 'opacity-60'}`}>{t('siteEditor.openNow.label')}</p>
        {hours ? (
          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{t('siteEditor.openNow.hint')}</p>
        ) : (
          <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
            {t('siteEditor.sections.reasons.noHours')}
            {' · '}
            <Link to={HOURS_PAGE} onClick={(e) => guardLinkClick(e, HOURS_PAGE)} className="font-medium underline underline-offset-2">
              {t('siteEditor.openNow.addHours')}
            </Link>
          </p>
        )}
      </div>
      <ToggleSwitch checked={on} onChange={turn} disabled={!hours} ariaLabel={t('siteEditor.openNow.label')} />
    </div>
  );
}

export default OpenNowSwitch;
