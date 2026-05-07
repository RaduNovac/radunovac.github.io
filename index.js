document.getElementById('current-year').textContent = new Date().getFullYear();

window.addEventListener('DOMContentLoaded', () => {

  /* ── SCROLL REVEAL ─────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

  /* ── PROJECT OVERLAY ───────────────────────────────── */
  const overlay   = document.getElementById('projOverlay');
  const frame     = document.getElementById('projOverlayFrame');
  const titleEl   = document.getElementById('projOverlayTitle');
  const openLink  = document.getElementById('projOverlayOpen');
  const closeBtn  = document.getElementById('projOverlayClose');

  function openProject(url, title) {
    frame.src    = url;
    titleEl.textContent = title;
    openLink.href = url;
    overlay.classList.add('active');
    document.body.classList.add('overlay-open');
  }

  function closeProject() {
    overlay.classList.remove('active');
    document.body.classList.remove('overlay-open');
    // delay src clear so the slide-out animation finishes cleanly
    setTimeout(() => { frame.src = ''; }, 420);
  }

  // intercept every project card click
  document.querySelectorAll('.project-card').forEach(card => {
    card.addEventListener('click', e => {
      e.preventDefault();
      const url   = card.getAttribute('href');
      const title = card.querySelector('.project-title')?.textContent?.trim() || 'Project';
      if (url && url !== '#') openProject(url, title);
    });
  });

  closeBtn.addEventListener('click', closeProject);

  // close on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) closeProject();
  });

  // click on the dark backdrop (not the bar or frame)
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeProject();
  });

});