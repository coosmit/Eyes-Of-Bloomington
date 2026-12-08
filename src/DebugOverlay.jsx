import { lazy, Suspense, useEffect, useState } from 'react';

const Diagnostics = lazy(() => import('./Diagnostics'));

function debugEnabled() {
  const hashQuery = window.location.hash.split('?')[1] || '';
  return new URLSearchParams(window.location.search).get('debug') === '1'
    || new URLSearchParams(hashQuery).get('debug') === '1';
}

export default function DebugOverlay() {
  const [enabled, setEnabled] = useState(debugEnabled);

  useEffect(() => {
    const update = () => setEnabled(debugEnabled());
    window.addEventListener('hashchange', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('popstate', update);
    };
  }, []);

  return enabled ? <Suspense fallback={null}><Diagnostics /></Suspense> : null;
}
