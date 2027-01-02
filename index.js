document.getElementById('current-year').textContent = new Date().getFullYear();

const obs = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

// Project filters
const filters = document.querySelectorAll('.filter');
filters.forEach(btn => btn.addEventListener('click', () => {
  filters.forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });
  document.querySelectorAll('.project-group').forEach(c => {
    c.hidden = btn.dataset.filter !== 'all' && c.dataset.cat !== btn.dataset.filter;
  });
}));

// Desktop: keep each category on two rows, adding columns (scrollable) when needed.
const desktop = window.matchMedia('(min-width: 1101px)');
function fitGrids() {
  if (!desktop.matches) return;
  document.querySelectorAll('.projects-grid').forEach(grid => {
    const cells = [...grid.children].reduce((n, c) => n + (c.matches('.tall, .wide') ? 2 : 1), 0);
    let cols = Math.max(4, Math.ceil(cells / 2));
    grid.style.setProperty('--cols', cols);
    // Wide tiles can leave gaps that push a card to a third row.
    while (cols < cells && getComputedStyle(grid).gridTemplateRows.split(' ').length > 2) {
      grid.style.setProperty('--cols', ++cols);
    }
  });
}
desktop.addEventListener('change', fitGrids);
fitGrids();

// Mobile menu
const menuBtn = document.getElementById('menuBtn');
const navLinks = document.getElementById('navLinks');
function setMenu(open) {
  navLinks.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', open);
}
menuBtn.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
navLinks.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
