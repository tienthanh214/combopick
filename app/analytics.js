'use strict';

// Match little-projects: one page view after five seconds on GitHub Pages.
if (location.origin === 'https://tienthanh214.github.io' &&
    ['/combopick', '/combopick/', '/combopick/index.html'].includes(location.pathname)) {
  window.setTimeout(() => {
    const script = document.createElement('script');
    script.src = 'https://gc.zgo.at/count.js';
    script.async = true;
    script.dataset.goatcounter = 'https://jug.goatcounter.com/count';
    script.dataset.goatcounterSettings = '{"no_onload":true}';
    script.addEventListener('load', () => {
      window.goatcounter?.count?.({path: '/combopick'});
    }, {once: true});
    document.head.append(script);
  }, 5000);
}
