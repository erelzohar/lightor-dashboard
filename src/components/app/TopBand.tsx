import React from 'react';

/**
 * LT-754: the strip behind the status bar on a dark page (see `.lt-top-band`
 * in index.css): the page's dark colour where the status bar's icons are
 * light, a light colour where they are dark. `fixed` lays it over the page
 * (the builder, inside the dashboard's layout); otherwise it takes its room
 * in the page's flow.
 */
const TopBand: React.FC<{ dark?: string; light?: string; fixed?: boolean }> = ({ dark = '#000000', light = '#ffffff', fixed = false }) => (
  <div
    aria-hidden="true"
    data-testid="top-band"
    className={`lt-top-band shrink-0 w-full ${fixed ? 'fixed top-0 inset-x-0 z-[70]' : ''}`}
    style={{ height: 'env(safe-area-inset-top)', ['--lt-band-dark' as string]: dark, ['--lt-band-light' as string]: light }}
  />
);

export default TopBand;
