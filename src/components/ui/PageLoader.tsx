import React from 'react';
import { useHoldAppSplash } from '../../hooks/useHoldAppSplash';

/**
 * A page's first-load ring, centred in the page. LT-750: on the first screen
 * after the app starts, Lighty's loading screen stays over it (useHoldAppSplash),
 * so the owner goes from Lighty straight to the page; afterwards it is the
 * plain ring it always was.
 */
const PageLoader: React.FC = () => {
  useHoldAppSplash();
  return (
    <div className="min-h-screen flex items-center justify-center" data-testid="page-loader">
      <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
};

export default PageLoader;
