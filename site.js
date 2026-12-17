/* Progressive enhancements: the content remains available without JavaScript. */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  // Modest entrance motion; no content is hidden unless the observer is available.
  const reveals = Array.from(document.querySelectorAll('[data-reveal]'));
  if ('IntersectionObserver' in window && reveals.length) {
    try {
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: .07, rootMargin: '0px 0px -3% 0px' });
      reveals.forEach(element => observer.observe(element));
      root.classList.add('motion-ready');
    } catch (error) {
      root.classList.remove('motion-ready');
    }
  }

  const gallery = document.querySelector('.ref-journey');
  const sticky = gallery && gallery.querySelector('.ref-sticky');
  const viewport = gallery && gallery.querySelector('.ref-viewport');
  const track = gallery && gallery.querySelector('.ref-track');
  const cards = gallery ? Array.from(gallery.querySelectorAll('.ref-card')) : [];
  const hint = gallery && gallery.querySelector('.ref-hint');
  const progressBar = gallery && gallery.querySelector('.ref-progress span');
  const counter = gallery && gallery.querySelector('.ref-counter');
  const controls = gallery && gallery.querySelector('.ref-buttons');
  const previous = gallery && gallery.querySelector('.ref-previous');
  const next = gallery && gallery.querySelector('.ref-next');
  const decor = Array.from(document.querySelectorAll('.technologies, .partnership'));
  const journeyVisual = document.querySelector('.journey-visual');
  const serviceIntro = document.querySelector('.journey .intro');
  const techJourney = document.querySelector('.tech-journey');
  const techSticky = techJourney && techJourney.querySelector('.tech-sticky');
  const techList = techJourney && techJourney.querySelector('.tech-list');
  const techItems = techJourney ? Array.from(techJourney.querySelectorAll('.tech-item')) : [];
  const techToolbar = techJourney && techJourney.querySelector('.tech-toolbar');
  const techProgressBar = techJourney && techJourney.querySelector('.tech-progress span');
  const techCounter = techJourney && techJourney.querySelector('.tech-counter');
  const techPrevious = techJourney && techJourney.querySelector('.tech-previous');
  const techNext = techJourney && techJourney.querySelector('.tech-next');
  let distance = 0, run = 0, progress = 0, current = 0, enhanced = false, framePending = false;
  let techRun = 0, techEnhanced = false, techCurrent = 0;

  function updateControls(value) {
    progress = clamp(value, 0, 1);
    current = Math.round(progress * Math.max(0, cards.length - 1));
    if (progressBar) progressBar.style.setProperty('--ref-progress', String(progress));
    if (counter) counter.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(cards.length).padStart(2, '0');
    if (previous) previous.disabled = progress <= .001;
    if (next) next.disabled = progress >= .999;
  }

  function render() {
    framePending = false;
    if (gallery && enhanced && run > 0) {
      const bounds = gallery.getBoundingClientRect();
      const stickyTop = parseFloat(window.getComputedStyle(sticky).top) || 0;
      const value = clamp((stickyTop - bounds.top) / run, 0, 1);
      gallery.style.setProperty('--ref-offset', (-distance * value).toFixed(2) + 'px');
      updateControls(value);
    }
    if (techEnhanced && techRun > 0) {
      const bounds = techJourney.getBoundingClientRect();
      const stickyTop = parseFloat(window.getComputedStyle(techSticky).top) || 0;
      const value = clamp((stickyTop - bounds.top) / techRun, 0, 1);
      const position = value * (techItems.length - 1);
      const spread = Math.min(techList.clientWidth * .32, 340);
      techCurrent = Math.round(position);
      techItems.forEach((item, index) => {
        const offset = index - position, depth = Math.abs(offset);
        item.style.setProperty('--tech-transform', 'translate3d(calc(-50% + ' + (offset * spread).toFixed(2) + 'px),' + (depth * 10).toFixed(2) + 'px,' + (-depth * 210).toFixed(2) + 'px) rotateY(' + (-offset * 10).toFixed(2) + 'deg)');
        item.style.setProperty('--tech-opacity', String(clamp(1 - depth * .58, 0, 1)));
        item.style.setProperty('--tech-name-opacity', index === techCurrent ? '1' : '.08');
        item.style.setProperty('--tech-depth', String(index === techCurrent ? 200 : 100 - Math.round(depth * 10)));
      });
      if (techProgressBar) techProgressBar.style.setProperty('--tech-progress', String(value));
      if (techCounter) techCounter.textContent = String(techCurrent + 1).padStart(2, '0') + ' / ' + String(techItems.length).padStart(2, '0');
      if (techPrevious) techPrevious.disabled = value <= .001;
      if (techNext) techNext.disabled = value >= .999;
    }
    if (!reduceMotion.matches) {
      if (journeyVisual && serviceIntro) {
        const fade = clamp((window.innerHeight - serviceIntro.getBoundingClientRect().top) / (window.innerHeight * .9), 0, 1);
        journeyVisual.style.opacity = String(1 - fade * .96);
      }
      decor.forEach(element => {
        const box = element.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        const offset = clamp((window.innerHeight / 2 - (box.top + box.height / 2)) / window.innerHeight * 24, -18, 18);
        element.style.setProperty('--decor-shift', offset.toFixed(2) + 'px');
      });
    }
  }
  function requestRender() {
    if (!framePending) { framePending = true; window.requestAnimationFrame(render); }
  }

  function layoutTechnology() {
    if (!techJourney || !techSticky || !techList || techItems.length < 2) return;
    root.classList.remove('tech-motion');
    techEnhanced = false;
    techJourney.style.removeProperty('--tech-run');
    techJourney.style.removeProperty('--tech-content-height');
    techItems.forEach(item => {
      item.style.removeProperty('--tech-transform');
      item.style.removeProperty('--tech-opacity');
      item.style.removeProperty('--tech-name-opacity');
      item.style.removeProperty('--tech-depth');
    });
    if (techToolbar) techToolbar.hidden = true;
    if (!reduceMotion.matches && window.innerHeight >= 320 && window.CSS && CSS.supports('position', 'sticky') && CSS.supports('overflow', 'clip')) {
      techRun = (techItems.length - 1) * clamp(window.innerHeight * .53, 250, 600);
      techJourney.style.setProperty('--tech-run', techRun.toFixed(2) + 'px');
      root.classList.add('tech-motion');
      if (techToolbar) techToolbar.hidden = false;
      techJourney.style.setProperty('--tech-content-height', techSticky.offsetHeight + 'px');
      techEnhanced = true;
    } else {
      techRun = 0;
      if (journeyVisual) journeyVisual.style.removeProperty('opacity');
    }
    requestRender();
  }
  function goToTechnology(index) {
    if (!techEnhanced || techRun <= 0) return;
    const destination = clamp(index, 0, techItems.length - 1) / (techItems.length - 1);
    const stickyTop = parseFloat(window.getComputedStyle(techSticky).top) || 0;
    const top = window.scrollY + techJourney.getBoundingClientRect().top - stickyTop + destination * techRun;
    window.scrollTo({ top, behavior: 'smooth' });
  }
  if (techPrevious && techNext) {
    techPrevious.addEventListener('click', () => goToTechnology(techCurrent - 1));
    techNext.addEventListener('click', () => goToTechnology(techCurrent + 1));
    layoutTechnology();
  }

  function layoutGallery() {
    if (!gallery || !viewport || !track || !sticky || cards.length < 2) return;
    // Use the ordinary scrollable gallery for reduced motion and unsupported environments.
    root.classList.remove('ref-motion');
    gallery.style.removeProperty('--ref-run');
    gallery.style.removeProperty('--ref-offset');
    enhanced = false;
    distance = Math.max(0, track.scrollWidth - viewport.clientWidth);
    if (!reduceMotion.matches && distance > 2 && window.innerHeight >= 320 && window.CSS && CSS.supports('position', 'sticky')) {
      run = Math.max(distance * .9, window.innerHeight * .65);
      gallery.style.setProperty('--ref-run', run.toFixed(2) + 'px');
      root.classList.add('ref-motion');
      viewport.scrollLeft = 0;
      gallery.style.setProperty('--ref-content-height', sticky.offsetHeight + 'px');
      enhanced = true;
    } else {
      run = 0;
      updateControls(distance ? viewport.scrollLeft / distance : 0);
    }
    if (hint) hint.textContent = enhanced ? 'Weiter scrollen, um die Referenzen zu entdecken' : 'Horizontal wischen oder mit den Pfeiltasten bewegen';
    if (controls) controls.hidden = distance <= 2;
    requestRender();
  }

  function goTo(index) {
    if (!cards.length || distance <= 0) return;
    const destination = clamp(index, 0, cards.length - 1) / (cards.length - 1);
    if (enhanced) {
      const stickyTop = parseFloat(window.getComputedStyle(sticky).top) || 0;
      const top = window.scrollY + gallery.getBoundingClientRect().top - stickyTop + destination * run;
      window.scrollTo({ top, behavior: 'smooth' });
    } else {
      viewport.scrollTo({ left: destination * distance, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  }
  if (viewport && previous && next) {
    previous.addEventListener('click', () => goTo(current - 1));
    next.addEventListener('click', () => goTo(current + 1));
    viewport.addEventListener('scroll', () => { if (!enhanced && distance > 0) updateControls(viewport.scrollLeft / distance); }, { passive: true });
    viewport.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(current + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    layoutGallery();
  }
  window.addEventListener('scroll', requestRender, { passive: true });
  window.addEventListener('resize', layoutGallery, { passive: true });
  window.addEventListener('resize', layoutTechnology, { passive: true });
  const motionChange = () => { layoutGallery(); layoutTechnology(); requestRender(); };
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', motionChange);
  else if (reduceMotion.addListener) reduceMotion.addListener(motionChange);

  // A subtle ring follows a real mouse; the native cursor stays visible and usable.
  const aura = document.querySelector('.cursor-aura');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (aura) {
    document.addEventListener('pointermove', event => {
      if (!finePointer.matches || reduceMotion.matches || event.pointerType !== 'mouse') return;
      aura.style.transform = 'translate3d(' + event.clientX + 'px,' + event.clientY + 'px,0)';
      aura.classList.add('is-visible');
    }, { passive: true });
    document.addEventListener('pointerover', event => {
      const interactive = event.target instanceof Element && event.target.closest('a, button');
      aura.classList.toggle('is-interactive', Boolean(interactive));
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => aura.classList.remove('is-visible'));
    window.addEventListener('blur', () => aura.classList.remove('is-visible'));
  }
})();
