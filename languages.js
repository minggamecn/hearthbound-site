// The links work without scripting. Keep the reader's section across translations.
(() => {
  const menu = document.querySelector('.languages');
  function syncSection() {
    for (const link of menu.querySelectorAll('a')) link.hash = location.hash;
  }
  syncSection();
  window.addEventListener('hashchange', syncSection);
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('focusin', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
})();
