(() => {
  const year = document.getElementById('year') || document.getElementById('current-year');
  if (year) year.textContent = new Date().getFullYear();
  const btn = document.getElementById('menuBtn');
  const links = document.getElementById('navLinks');
  const setMenu = open => { links.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
  btn.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  links.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
})();

// Clickable tiles that are not <button>: make them usable from the keyboard too.
document.querySelectorAll('.tool :is(.d-opt,.flag-item,.toggle-row,.choice-card)').forEach(el => {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
  });
});
