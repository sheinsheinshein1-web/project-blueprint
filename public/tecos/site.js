const form = document.querySelector('#request-form');

if (form) {
  const hints = {
    stm: 'Укажите изделие, планируемый объём, требования к упаковке и сроки',
    wholesale: 'Укажите интересующие товары, объём и город поставки',
    general: 'Напишите, чем мы можем помочь'
  };
  const query = new URLSearchParams(location.search);
  const topic = form.elements.topic;
  if (Object.hasOwn(hints, query.get('topic'))) topic.value = query.get('topic');
  const initialTopic = topic.value;
  const message = form.elements.message;
  let productLine = '';
  function quoteProduct(name) {
    const note = productLine && message.value.startsWith(productLine)
      ? message.value.slice(productLine.length).trimStart() : message.value;
    productLine = 'Прошу предоставить оптовую цену на товар «' + name + '».';
    message.value = note ? productLine + '\n' + note : productLine;
  }
  if (initialTopic === 'wholesale' && query.has('product')) {
    quoteProduct(query.get('product').slice(0, 170));
  }
  message.placeholder = hints[topic.value];

  const status = form.querySelector('#request-status');
  const submit = form.querySelector('button[type=submit]');
  const hasService = document.querySelector('meta[name=tecos-mail-service]');
  const deliveryReady = hasService ? fetch(form.action + '/mode', {cache: 'no-store'})
    .then(async reply => reply.ok && (await reply.json()).delivery === 'smtp')
    .catch(() => false) : Promise.resolve(false);

  submit.disabled = false;
  form.addEventListener('input', () => {
    message.placeholder = hints[topic.value];
    status.textContent = '';
  });
  document.querySelectorAll('a[href="#request"][data-request-topic]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      topic.value = link.dataset.requestTopic;
      if (link.dataset.requestProduct) quoteProduct(link.dataset.requestProduct);
      message.placeholder = hints[topic.value];
      status.textContent = '';
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    submit.disabled = true;
    try {
      if (!await deliveryReady) {
        status.textContent = 'Отправка заявок пока не подключена.';
        return;
      }
      if (!form.reportValidity()) return;
      const fields = Object.fromEntries(new FormData(form));
      status.textContent = 'Отправляем заявку…';
      const reply = await fetch(form.action, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(fields)
      });
      if (!reply.ok || !(await reply.json()).ok) throw new Error('delivery');
      if (JSON.stringify(fields) === JSON.stringify(Object.fromEntries(new FormData(form)))) {
        form.reset();
        topic.value = initialTopic;
        message.placeholder = hints[initialTopic];
      }
      status.textContent = 'Заявка отправлена в отдел продаж ТЕКОС.';
    } catch {
      status.textContent = 'Не удалось отправить заявку. Попробуйте ещё раз.';
    } finally {
      submit.disabled = false;
    }
  });
}

const catalog = document.querySelector('#catalog');
if (catalog) {
  const links = [...catalog.querySelectorAll('[data-category-filter]')];
  const groups = [...catalog.querySelectorAll('.catalog-group')];
  const categories = {sponges: ['Губки', 'Губки для тела'], wipes: ['Салфетки'], insoles: ['Стельки']};

  function updateCatalog() {
    const params = new URLSearchParams(location.search);
    const category = params.get('category');
    const allowed = Object.hasOwn(categories, category) ? categories[category] : null;
    const brand = groups.find(group => group.id === params.get('brand'));
    const activeCategory = allowed ? category : 'all';
    links.forEach(link => {
      if (!brand && link.dataset.categoryFilter === activeCategory) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    groups.forEach(group => {
      const cards = [...group.querySelectorAll('.catalog-item')];
      cards.forEach(card => { card.hidden = !!allowed && !allowed.includes(card.dataset.category); });
      group.hidden = (brand && group !== brand) || cards.every(card => card.hidden);
    });
  }

  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const url = new URL(link.href);
      if (url.href !== location.href) history.pushState({}, '', url);
      updateCatalog();
    });
  }
  window.addEventListener('popstate', updateCatalog);
  updateCatalog();
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const brandReel = document.querySelector('.brand-reel');
if (brandReel && typeof Element.prototype.animate === 'function') {
  const track = brandReel.querySelector('.brand-reel-track');
  const originals = track.firstElementChild;
  const duplicate = originals.cloneNode(true);
  duplicate.setAttribute('aria-hidden', 'true');
  track.append(duplicate);
  brandReel.classList.add('is-ready');

  const pixelsPerSecond = 21;
  const cycleMs = () => originals.getBoundingClientRect().width / pixelsPerSecond * 1000;
  let duration = cycleMs();
  const loop = track.animate([{transform:'translateX(0)'}, {transform:'translateX(-50%)'}], {
    duration, iterations: Infinity, easing: 'linear'
  });
  loop.pause();
  let visible = false;
  let paused = reducedMotion.matches;
  let drag = null;
  const covers = [...track.querySelectorAll('img')];
  let viewportWidth, cardWidth, stride, depth;
  let paintRequest = 0;

  function measureCurve() {
    viewportWidth = brandReel.clientWidth;
    const card = originals.firstElementChild.getBoundingClientRect();
    cardWidth = card.width;
    stride = originals.getBoundingClientRect().width / originals.children.length;
    const sag = Math.min(card.height * .11, viewportWidth * (viewportWidth < 640 ? .015 : .021));
    depth = 2 * sag / card.height;
    brandReel.style.setProperty('--reel-curve', sag + 'px');
  }

  function edgeScale(x) {
    const normalized = (2 * x / viewportWidth) - 1;
    return 1 - depth + depth * Math.min(normalized * normalized, 2.25);
  }

  function projectCovers() {
    const offset = (Number(loop.currentTime) % duration) * pixelsPerSecond / 1000;
    const first = Math.max(0, Math.floor(offset / stride) - 1);
    const end = Math.min(covers.length, Math.ceil((offset + viewportWidth) / stride) + 1);
    for (let i = first; i < end; i++) {
      const x = i * stride - offset;
      const left = edgeScale(x);
      const ratio = left / edgeScale(x + cardWidth);
      // Keep the side edges vertical and give each its own projected height.
      covers[i].style.transform = `matrix3d(${ratio},0,0,${(ratio - 1) / cardWidth}, 0,${left},0,0, 0,0,1,0, 0,0,0,1)`;
    }
  }

  function paintReel() {
    projectCovers();
    paintRequest = requestAnimationFrame(paintReel);
  }
  measureCurve();

  function updatePlayback() {
    cancelAnimationFrame(paintRequest);
    if (visible && !paused && !drag && !document.hidden) {
      loop.play();
      paintReel();
    } else {
      loop.pause();
      projectCovers();
    }
  }

  function shiftBy(pixels) {
    const time = Number(loop.currentTime) + pixels / pixelsPerSecond * 1000;
    loop.currentTime = ((time % duration) + duration) % duration;
    projectCovers();
  }

  function togglePlayback() {
    paused = !paused;
    updatePlayback();
  }

  const reelSize = new ResizeObserver(() => {
    const phase = (Number(loop.currentTime) % duration) / duration;
    duration = cycleMs();
    loop.effect.updateTiming({duration});
    loop.currentTime = phase * duration;
    measureCurve();
    projectCovers();
  });
  reelSize.observe(originals);
  reelSize.observe(brandReel);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }).observe(brandReel);
  document.addEventListener('visibilitychange', updatePlayback);
  reducedMotion.addEventListener('change', () => {
    paused = reducedMotion.matches;
    updatePlayback();
  });

  brandReel.addEventListener('keydown', event => {
    if (event.target !== brandReel) return;
    if (event.key === ' ') {
      event.preventDefault();
      togglePlayback();
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const step = originals.getBoundingClientRect().width / originals.children.length;
      shiftBy(event.key === 'ArrowRight' ? step : -step);
    }
  });
  brandReel.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId, start:event.clientX, last:event.clientX, moved:false};
    brandReel.setPointerCapture(event.pointerId);
    brandReel.classList.add('is-dragging');
    updatePlayback();
  });
  brandReel.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.start) > 5) drag.moved = true;
    if (drag.moved) {
      shiftBy(drag.last - event.clientX);
      drag.last = event.clientX;
    }
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && event.type === 'pointerup') paused = !paused;
    drag = null;
    brandReel.classList.remove('is-dragging');
    updatePlayback();
  }
  brandReel.addEventListener('pointerup', release);
  brandReel.addEventListener('lostpointercapture', release);
  brandReel.addEventListener('pointercancel', release);
  updatePlayback();
}

const opening = document.querySelector('.opening');
const statementCurve = document.querySelector('.company-statement > .section-curve');
const sectionCurves = [...document.querySelectorAll('.section-curve')];
const overlapSequences = document.querySelectorAll('.overlap-sequence');
const statementText = document.querySelector('.statement-text');
const compactCurve = matchMedia('(max-width: 639px), (pointer: coarse) and (max-height: 550px)');
const mobileStory = matchMedia('(max-width: 767px), (pointer: coarse) and (orientation: landscape) and (max-height: 550px)');
const contractStory = document.querySelector('.contract-story');
const contractPanel = contractStory?.querySelector('.commission');
const chapterFrames = [...document.querySelectorAll('.chapter-frame')];
const gallery = document.querySelector('.story-gallery');
const storyControls = document.querySelector('.story-controls');
if (storyControls) storyControls.hidden = false;
const frameNumber = storyControls?.querySelector('[data-frame-number]');
const storyVeil = contractStory?.querySelector('.story-veil');
const contractTrack = contractStory?.parentElement;
const panorama = opening?.querySelector('.panorama');
const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
const touchPointer = matchMedia('(pointer: coarse)');
const nativeScrollEffects = CSS.supports('view-timeline-name: --cover') &&
  CSS.supports('animation-range: contain 0px contain 100svh');
const nativeCoverScroll = CSS.supports('animation-timeline: scroll(root block)') &&
  CSS.supports('animation-range: 0px 60svh');
const pointer = {x: 0, y: 0, targetX: 0, targetY: 0};
const photographicScenes = [...document.querySelectorAll('.film-image, .inside-art')].map(image => ({image, bounds:null}));
const clamp = (value, min=0, max=1) => Math.min(max,Math.max(min,value));
let currentChapter = 0;
let requestedChapter = 0;
let frameRequest = 0;
let layout = null;
let previousY = null;
let coverAnimation = null;
let storyAnimations = [];
let lastRevealProgress = null;
let wheelScroll = null;

function readyPhoto(image) {
  image.loading = 'eager';
  return image.decode().catch(() => image.complete && image.naturalWidth > 0);
}

function prepareNeighbors(index) {
  for (const step of [-1, 1]) {
    const neighbor = (index + step + chapterFrames.length) % chapterFrames.length;
    readyPhoto(chapterFrames[neighbor].querySelector('img'));
  }
}

async function changeChapter(step) {
  const next = (requestedChapter + step + chapterFrames.length) % chapterFrames.length;
  requestedChapter = next;
  const photo = chapterFrames[next].querySelector('img');
  await readyPhoto(photo);
  if (next !== requestedChapter) return;
  if (!photo.naturalWidth) {
    requestedChapter = currentChapter;
    return;
  }
  chapterFrames.forEach((frame, index) => {
    frame.toggleAttribute('data-previous', index === currentChapter);
    frame.setAttribute('aria-hidden', String(index !== next));
  });
  gallery.setAttribute('data-switched', '');
  currentChapter = next;
  frameNumber.textContent = String(currentChapter + 1);
  prepareNeighbors(next);
}

const preloadSections = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    preloadSections.unobserve(entry.target);
    if (entry.target === gallery) {
      readyPhoto(chapterFrames[currentChapter].querySelector('img'));
      prepareNeighbors(currentChapter);
    } else {
      for (const image of entry.target.querySelectorAll('img')) readyPhoto(image);
    }
  }
}, {rootMargin:'1600px 0px'});
document.querySelectorAll('.story-gallery, .family-pair, .atlas, .footer-frame').forEach(section => preloadSections.observe(section));

storyControls?.querySelectorAll('button').forEach(button => {
  button.addEventListener('click', () => changeChapter(Number(button.dataset.step)));
});

let swipeStart = null;
gallery?.addEventListener('pointerdown', event => {
  swipeStart = null;
  if (event.isPrimary && event.pointerType === 'touch' && mobileStory.matches &&
      !storyControls.hidden && !event.target.closest('a, button')) {
    swipeStart = {id:event.pointerId, x:event.clientX, y:event.clientY};
  }
});
gallery?.addEventListener('pointercancel', () => { swipeStart = null; });
gallery?.addEventListener('pointerup', event => {
  const start = swipeStart;
  swipeStart = null;
  if (start?.id !== event.pointerId || storyControls.hidden) return;
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    changeChapter(dx < 0 ? 1 : -1);
  }
});

function readBounds(section) {
  const box = section.getBoundingClientRect();
  return {top:box.top + scrollY, height:box.height};
}

function measureLayout() {
  const reduced = reducedMotion.matches;
  opening?.parentElement.classList.toggle('fallback-cover', !nativeCoverScroll);
  contractTrack?.classList.toggle('scroll-scenes', !reduced);
  contractTrack?.classList.toggle('native-reveal', !reduced && nativeScrollEffects);
  const viewport = contractPanel && touchPointer.matches && !reduced
    ? (parseFloat(getComputedStyle(contractPanel).minHeight) || window.innerHeight)
    : window.innerHeight;
  for (const pair of overlapSequences) {
    const outgoing = pair.firstElementChild;
    if (outgoing === contractTrack) continue;
    // Keep the bottom of a tall panel accessible before the following section covers it.
    pair.style.setProperty('--overlap-top', Math.min(0, viewport - outgoing.offsetHeight) + 'px');
  }
  let coverTravel = 0;
  if (opening && touchPointer.matches) {
    // The small viewport stays constant while Safari retracts its toolbar.
    const smallViewport = parseFloat(getComputedStyle(statementText.parentElement).minHeight);
    opening.style.setProperty('--cover-top', Math.min(0, Math.round(smallViewport) - opening.offsetHeight) + 'px');
    coverTravel = smallViewport * .6;
    coverAnimation = !reduced && !nativeCoverScroll
      ? opening.querySelector('.panorama-word').getAnimations()[0] : null;
  }
  let reveal = null;
  if (contractTrack && !reduced) {
    const height = contractPanel.offsetHeight;
    const spaceBelow = statementText.parentElement.offsetHeight - statementText.offsetTop - statementText.offsetHeight;
    const spaceAbove = statementText.offsetTop + statementCurve.clientHeight * (compactCurve.matches ? .34 : 1);
    const markHeight = Math.min(contractPanel.clientWidth * .56, viewport * .36) * 106 / 107;
    const lead = mobileStory.matches ? spaceBelow + (height - markHeight) / 2 - spaceAbove : height * .16;
    contractTrack.parentElement.style.setProperty('--story-lead', Math.round(clamp(lead, 0, Math.max(0, spaceBelow - 12))) + 'px');
    const pinDelay = Math.max(0, height - viewport);
    contractTrack.style.setProperty('--stage-top', -pinDelay + 'px');
    contractTrack.style.setProperty('--pin-delay', pinDelay + 'px');
    const start = readBounds(contractTrack).top + pinDelay;
    reveal = {start, distance:parseFloat(getComputedStyle(contractTrack, '::after').height)};
  }
  layout = {
    reduced, viewport, width:document.documentElement.clientWidth, reveal,
    curveScale: compactCurve.matches ? .34 : 1,
    hero:opening && {top:readBounds(opening.parentElement).top, height:opening.offsetHeight, coverTravel},
    curves:sectionCurves.map(curve => ({curve, top:readBounds(curve.parentElement).top})),
  };
  if (reveal && !nativeScrollEffects) {
    storyAnimations = [storyVeil, ...contractPanel.querySelectorAll('.commission-intro,.commission-benefits')]
      .flatMap(element => element.getAnimations());
    lastRevealProgress = null;
    updateReveal(scrollY);
  }
  for (const scene of photographicScenes) scene.bounds=readBounds(scene.image.parentElement);
  previousY=null;
  queuePaint();
}

function updateReveal(y) {
  const {start, distance} = layout.reveal;
  const progress = clamp((y - start) / Math.max(distance, 1));
  if (progress === lastRevealProgress) return;
  for (const animation of storyAnimations) animation.currentTime = progress * 1000;
  lastRevealProgress = progress;
}

function updatePanoramaPointer(visible) {
  if (!visible || reducedMotion.matches || !finePointer.matches) {
    pointer.targetX = 0;
    pointer.targetY = 0;
  }
  if (pointer.x === pointer.targetX && pointer.y === pointer.targetY) return;
  const settle = (current, target) => Math.abs(current - target) < .003 ? target : current + (target - current) * .075;
  pointer.x = visible ? settle(pointer.x, pointer.targetX) : 0;
  pointer.y = visible ? settle(pointer.y, pointer.targetY) : 0;
  panorama.style.setProperty('--land-x', (-6 * pointer.x).toFixed(2) + 'px');
  panorama.style.setProperty('--land-y', (-4 * pointer.y).toFixed(2) + 'px');
  panorama.style.setProperty('--sky-x', (-2 * pointer.x).toFixed(2) + 'px');
  panorama.style.setProperty('--sky-y', (-1.5 * pointer.y).toFixed(2) + 'px');
  if (pointer.x !== pointer.targetX || pointer.y !== pointer.targetY) queuePaint();
}

function paintScrollScenes() {
  frameRequest=0;
  if (!layout || document.hidden) return;
  const y=window.scrollY;
  const {viewport,hero,reduced}=layout;
  const heroVisible = hero && y < hero.top + hero.height && y + viewport > hero.top;
  if (panorama) updatePanoramaPointer(heroVisible);
  if (y===previousY) return;
  previousY=y;
  if (!nativeScrollEffects || reduced) {
    const curveTravel = viewport * (compactCurve.matches ? 1.2 : 1);
    for (const {curve, top} of layout.curves) {
      const progress = reduced ? 1 : clamp((y + viewport - top) / curveTravel);
      const bend = progress * progress * (3 - 2 * progress) * layout.curveScale;
      const scale = bend.toFixed(4);
      if (curve.style.getPropertyValue('--bend') !== scale) curve.style.setProperty('--bend', scale);
    }
  }
  if (coverAnimation) {
    const time = clamp((y - hero.top) / hero.coverTravel) * 1000;
    if (coverAnimation.currentTime !== time) coverAnimation.currentTime = time;
  }
  if (heroVisible && !touchPointer.matches) {
    const displacement=reduced ? 0 : clamp(y-hero.top,0,hero.height);
    panorama.style.setProperty('--cover-lift', (52 * displacement / hero.height).toFixed(2) + 'px');
  }
  if (!nativeScrollEffects && !touchPointer.matches) {
    for (const {image,bounds} of photographicScenes) {
      if (y + viewport <= bounds.top || y >= bounds.top + bounds.height) continue;
      const distance = y + viewport/2 - bounds.top - bounds.height/2;
      const offset=reduced ? 0 : clamp(distance*.14,-bounds.height*.08,bounds.height*.08);
      image.style.transform='translate3d(0,'+offset.toFixed(2)+'px,0)';
    }
  }
  if (layout.reveal && !nativeScrollEffects) updateReveal(y);
}

function queuePaint() {
  if (!frameRequest && !document.hidden) frameRequest=requestAnimationFrame(paintScrollScenes);
}

function updateWheelScroll() {
  // Safari sends an inertial trackpad stream. Its native scroll drives the same timeline as the mask.
  const enabled = finePointer.matches && !reducedMotion.matches && navigator.vendor !== 'Apple Computer, Inc.';
  if (!enabled) {
    wheelScroll?.destroy();
    wheelScroll = null;
  } else if (!wheelScroll && window.Lenis) {
    wheelScroll = new window.Lenis({
      autoRaf: true, lerp: .085, wheelMultiplier: .9, smoothWheel: true, syncTouch: false,
      allowNestedScroll: true, stopInertiaOnNavigate: true
    });
    wheelScroll.on('scroll', () => {
      if (wheelScroll.isScrolling !== 'smooth') return;
      cancelAnimationFrame(frameRequest);
      paintScrollScenes();
    });
  }
}

if (panorama) {
  updateWheelScroll();
  finePointer.addEventListener('change', updateWheelScroll);
  reducedMotion.addEventListener('change', updateWheelScroll);
  opening.addEventListener('pointermove', event => {
    if (!finePointer.matches || reducedMotion.matches || event.pointerType === 'touch' || !layout) return;
    pointer.targetX = clamp(2 * event.clientX / document.documentElement.clientWidth - 1, -1, 1);
    pointer.targetY = clamp(2 * (event.clientY - opening.getBoundingClientRect().top) / layout.hero.height - 1, -1, 1);
    queuePaint();
  }, {passive: true});
  opening.addEventListener('pointerleave', () => {
    pointer.targetX = 0;
    pointer.targetY = 0;
    queuePaint();
  });
  finePointer.addEventListener('change', queuePaint);
  mobileStory.addEventListener('change', measureLayout);
}

if (opening || photographicScenes.length || sectionCurves.length) {
  measureLayout();
  compactCurve.addEventListener('change', measureLayout);
  window.addEventListener('scroll', () => {
    if (nativeScrollEffects && touchPointer.matches && !coverAnimation) return;
    if (wheelScroll?.isScrolling !== 'smooth') queuePaint();
  }, {passive:true});
  window.addEventListener('resize', () => {
    if (contractPanel && touchPointer.matches && !layout.reduced &&
        layout.width === document.documentElement.clientWidth &&
        layout.viewport === parseFloat(getComputedStyle(contractPanel).minHeight)) return;
    measureLayout();
  }, {passive:true});
  window.addEventListener('pageshow',measureLayout);
  reducedMotion.addEventListener('change',measureLayout);
  // Measure after resize notifications. A font swap can also change the section overlap.
  let resizeFrame = 0;
  new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      measureLayout();
    });
  }).observe(document.body);
  document.fonts.ready.then(measureLayout);
}

const mobileNav = document.querySelector('.mobile');
const footerLandscape = document.querySelector('.footer-landscape');
if (footerLandscape) {
  const footerObserver = new IntersectionObserver(([entry]) => {
    footerLandscape.classList.toggle('is-visible', entry.isIntersecting);
  });
  footerObserver.observe(footerLandscape);
}
const desktopNav = document.querySelector('.desktop-nav');
const siteHeader = document.querySelector('.site-head');
const headerSurfaces = document.querySelectorAll(
  '.opening, .company-statement, .factory-materials, .service-products, .overlap-front:has(> .factory-materials, > .service-products) > .section-curve, ' +
  '.contract-story, .production-gallery, .film-section, body:not(.page-brands) .inside-cover, .process, footer, .overlap-front:not(:has(> .factory-materials, > .service-products))'
);
let headerObserver;

function watchHeaderContrast() {
  headerObserver?.disconnect();
  const center = Math.floor(siteHeader.offsetHeight / 2);
  const bottom = Math.max(0, window.innerHeight - center - 1);
  const intersections = new Set();
  // Sample the strip behind the navigation labels, including on anchor jumps.
  headerObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) intersections.add(entry.target);
      else intersections.delete(entry.target);
    }
    const overLightPanel = [...intersections].some(section => section.classList.contains('overlap-front'));
    siteHeader.toggleAttribute('data-white-ink', intersections.size > 0 && !overLightPanel);
  }, {rootMargin: `-${center}px 0px -${bottom}px`});
  headerSurfaces.forEach(section => headerObserver.observe(section));
}

watchHeaderContrast();
// Rebuild the observer once Safari's toolbar settles after a viewport resize.
let headerResizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(headerResizeTimer);
  headerResizeTimer = setTimeout(watchHeaderContrast, 120);
}, {passive:true});
const navigationGroups = document.querySelectorAll('.site-head .nav-group');
let hoverTimer;
let closeHoverTimer;

function schedulePointerClose(disclosure) {
  clearTimeout(closeHoverTimer);
  closeHoverTimer = setTimeout(() => {
    if (disclosure.querySelector(':focus-visible')) return;
    disclosure.open = false;
  }, 180);
}

function closeNavigation() {
  clearTimeout(hoverTimer);
  clearTimeout(closeHoverTimer);
  for (const group of navigationGroups) group.open = false;
  mobileNav.open = false;
}

for (const item of desktopNav.querySelectorAll('.nav-item')) {
  const group = item.querySelector('.nav-group');
  item.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    if (group.open) clearTimeout(closeHoverTimer);
    if (group.open || desktopNav.querySelector('.nav-panel :focus-visible')) return;
    hoverTimer = setTimeout(() => { group.open = true; }, 140);
  });
  item.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(hoverTimer);
    if (group.open) schedulePointerClose(group);
  });
  group.querySelector('summary').addEventListener('click', () => clearTimeout(hoverTimer));
  item.addEventListener('focusout', event => {
    if (event.relatedTarget && !item.contains(event.relatedTarget)) group.open = false;
  });
}
siteHeader.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse' && mobileNav.open) clearTimeout(closeHoverTimer);
});
siteHeader.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && mobileNav.open) schedulePointerClose(mobileNav);
});
// Show the row under the finger immediately, including when a browser delays :active.
mobileNav.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.pointerType === 'mouse') return;
  event.target.closest('nav a, nav summary')?.setAttribute('data-pressed', '');
});
function releaseMenuRow() {
  mobileNav.querySelector('[data-pressed]')?.removeAttribute('data-pressed');
}
mobileNav.addEventListener('pointerup', releaseMenuRow);
mobileNav.addEventListener('pointercancel', releaseMenuRow);
mobileNav.addEventListener('lostpointercapture', releaseMenuRow);
mobileNav.addEventListener('focusout', event => {
  if (event.relatedTarget && !mobileNav.contains(event.relatedTarget)) closeNavigation();
});
mobileNav.addEventListener('toggle', () => {
  if (!mobileNav.open) {
    for (const group of mobileNav.querySelectorAll('.nav-group[open]')) group.open = false;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  clearTimeout(hoverTimer);
  const group = document.querySelector('.site-head .nav-group[open]');
  const disclosure = group || (mobileNav.open && mobileNav);
  if (disclosure) {
    disclosure.open = false;
    disclosure.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (event.target.closest('a') || !event.target.closest('.nav-group, .mobile > summary')) {
    closeNavigation();
  }
});
matchMedia('(max-width:980px)').addEventListener('change', closeNavigation);
window.addEventListener('pageshow', closeNavigation);
