// Only the English homepage chooses a route. Explicit links always win.
(() => {
  function route(tag) {
    const [lang, script, region] = tag.toLowerCase().split('-');
    if (lang === 'zh') {
      if (script === 'hans') return 'zh/';
      const traditional = ['tw', 'hk', 'mo'];
      return script === 'hant' || traditional.includes(script) || traditional.includes(region) ? 'zh-hant/' : 'zh/';
    }
    if (lang === 'pt') return 'pt-br/';
    if (['de', 'es', 'fr', 'ja', 'ko'].includes(lang)) return lang + '/';
    if (lang === 'en') return '';
  }

  const target = new URL(location.href);
  const explicit = target.searchParams.get('lang');
  const choices = explicit ? [explicit] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const language of choices) {
    const path = route(language);
    if (path === undefined) continue;
    if (path) {
      target.pathname = new URL(path, target).pathname;
      target.searchParams.delete('lang');
      location.replace(target);
    }
    break;
  }
})();
