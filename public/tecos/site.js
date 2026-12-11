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
const storySymbol = contractStory?.querySelector('#reveal-symbol');
const symbolBounds = storySymbol?.firstElementChild.getBBox();
const symbolPaths = storySymbol ? [...storySymbol.children].map(path => ({
  shape:new Path2D(path.getAttribute('d')), rule:path.getAttribute('fill-rule') || 'nonzero'
})) : [];
const panorama = opening?.querySelector('.panorama');
const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
const touchPointer = matchMedia('(pointer: coarse)');
const nativeScrollEffects = CSS.supports('view-timeline-name: --cover') &&
  CSS.supports('animation-range: contain 0px contain 100svh');
const pointer = {x: 0, y: 0, targetX: 0, targetY: 0};
const photographicScenes = [...document.querySelectorAll('.film-image, .inside-art')].map(image => ({image, bounds:null}));
const clamp = (value, min=0, max=1) => Math.min(max,Math.max(min,value));
let currentChapter = 0;
let requestedChapter = 0;
let frameRequest = 0;
let layout = null;
let previousY = null;
let storyAnimations = [];
let storyTimeline = null;
let lastStoryGeometry = '';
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
  contractStory?.classList.toggle('scroll-scenes', !reduced);
  const viewport = contractPanel && touchPointer.matches && !reduced
    ? (parseFloat(getComputedStyle(contractPanel).minHeight) || window.innerHeight)
    : window.innerHeight;
  for (const pair of overlapSequences) {
    // Let a tall form scroll to its last field before the next section covers it.
    const top = Math.min(0, viewport - pair.firstElementChild.getBoundingClientRect().height);
    pair.style.setProperty('--overlap-top', top + 'px');
  }
  layout = {
    reduced, viewport, width:document.documentElement.clientWidth,
    curveScale: compactCurve.matches ? .34 : 1,
    hero:opening && {top: readBounds(opening.parentElement).top, height: opening.offsetHeight},
    story:contractStory && {top:readBounds(contractStory.parentElement).top, height:contractStory.offsetHeight + contractStory.nextElementSibling.offsetHeight},
    pinHeight:contractPanel?.offsetHeight,
    curves:sectionCurves.map(curve => ({curve, top:readBounds(curve.parentElement).top})),
  };
  if (contractStory) {
    const width = contractPanel.clientWidth;
    const height = layout.pinHeight;
    const startScale = Math.min(width * .56, height * .36) / symbolBounds.width;
    let centerY = height * .34;
    if (mobileStory.matches && !reduced) {
      // Measure from the fully raised arc, independently of the current scroll position.
      const curveTop = statementCurve.getBoundingClientRect().bottom - statementCurve.clientHeight * layout.curveScale;
      const text = statementText.getBoundingClientRect();
      const gap = text.top - curveTop;
      centerY = text.bottom + scrollY + gap - layout.story.top + symbolBounds.height * startScale / 2;
    }
    // Keep the zoom bounded once the blue layer has faded.
    const innerRadius = symbolBounds.width * .08;
    const endScale = Math.min(startScale * 7, Math.hypot(width, height) / (2 * innerRadius));
    // The approaching sign reaches the screen centre before the photo panel becomes sticky.
    const zoomStart = layout.story.top + centerY - layout.viewport / 2;
    const zoomEnd = layout.story.top + layout.story.height - height;
    layout.symbol = {width, height, startScale, endScale, zoomStart, zoomEnd};
    configureStoryMotion();
    updateStoryWindow(scrollY);
  }
  for (const scene of photographicScenes) scene.bounds=readBounds(scene.image.parentElement);
  previousY=null;
  queuePaint();
}

function veilFrame(scrollPosition) {
  const {height, startScale, endScale, zoomStart, zoomEnd} = layout.symbol;
  const fraction = clamp((scrollPosition - zoomStart) / Math.max(1, zoomEnd - zoomStart));
  const pinTop = Math.max(0, layout.story.top - scrollPosition);
  const fade = clamp((fraction - .41) / .43);
  const ease = fraction * (.15 + .85 * fraction);
  const scale = startScale * (endScale / startScale) ** ease;
  const pan = clamp((fraction - .55) / .45);
  const focus = pan * pan * (3 - 2 * pan);
  const screenY = layout.viewport / 2 + Math.max(0, zoomStart - scrollPosition);
  const anchorY = screenY - pinTop;
  const x = -symbolBounds.width * .16 * focus * scale;
  const y = (anchorY - height / 2) * (1 - focus) + symbolBounds.height * .28 * focus * scale;
  return {transform: `translate3d(${x}px,${y}px,0) scale(${scale / startScale})`,
          opacity: 1 - Math.sin(fade * Math.PI / 2)};
}

function drawStoryVeil(width, height, startScale) {
  // Keep the vector edges at the initial display resolution and bound the texture on Retina screens.
  const plateHeight = height * 2;
  const density = Math.min(devicePixelRatio, 2, Math.sqrt(4000000 / (width * plateHeight)));
  storyVeil.width = Math.ceil(width * density);
  storyVeil.height = Math.ceil(plateHeight * density);
  const ctx = storyVeil.getContext('2d');
  ctx.scale(storyVeil.width / width, storyVeil.height / plateHeight);
  ctx.save();
  ctx.translate(width * .72, plateHeight * .96);
  ctx.scale(width * .743, plateHeight * .41);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const colors = getComputedStyle(contractStory);
  gradient.addColorStop(0, colors.getPropertyValue('--brand-light').trim() || '#0078a7');
  gradient.addColorStop(1, colors.getPropertyValue('--brand-blue').trim() || '#004e96');
  ctx.fillStyle = gradient;
  ctx.fillRect(-2, -3, 4, 4);
  ctx.restore();
  ctx.translate(width / 2, height);
  ctx.scale(startScale, startScale);
  ctx.translate(-symbolBounds.x - symbolBounds.width / 2, -symbolBounds.y - symbolBounds.height / 2);
  ctx.globalCompositeOperation = 'destination-out';
  for (const {shape, rule} of symbolPaths) ctx.fill(shape, rule);
}

function configureStoryMotion() {
  const {zoomStart, zoomEnd, height, width} = layout.symbol;
  const top = layout.story.top;
  const geometry = [width, height, devicePixelRatio, layout.viewport, (zoomStart - top).toFixed(2), (zoomEnd - top).toFixed(2), layout.reduced].join('/');
  if (geometry === lastStoryGeometry) return;
  lastStoryGeometry = geometry;
  for (const animation of storyAnimations) animation.cancel();
  storyAnimations = [];
  storyTimeline = null;
  if (layout.reduced) return;
  drawStoryVeil(width, height, layout.symbol.startScale);
  // All tracks share the unpinned outer section as their scroll reference.
  if (typeof ViewTimeline === 'function' && CSS.supports('animation-range: contain -10px contain 20px')) {
    storyTimeline = new ViewTimeline({subject:contractStory.parentElement, axis:'block', inset:'0px'});
  }
  const motion = (element, frames, start, end) => {
    const options = storyTimeline
      ? {timeline:storyTimeline, rangeStart:`contain ${start}px`, rangeEnd:`contain ${end}px`, fill:'both'}
      : {duration:1000, fill:'both'};
    const animation = element.animate(frames, options);
    if (!storyTimeline) animation.pause();
    storyAnimations.push(animation);
  };
  const frames = Array.from({length:41}, (_, i) => veilFrame(zoomStart + (zoomEnd - zoomStart) * i / 40));
  motion(storyVeil, frames, zoomStart - top, zoomEnd - top);
  const content = [{opacity:0}, {offset:.78, opacity:0, easing:'ease-in-out'}, {offset:.90, opacity:1}, {opacity:1}];
  for (const element of contractPanel.querySelectorAll('.commission-intro,.commission-benefits')) {
    motion(element, content, zoomStart - top, zoomEnd - top);
  }
  // Its own range ends exactly when the stage reaches the top of the viewport.
  motion(contractStory.querySelector('.contract-photo'),
    [{transform:`translateY(${-height}px)`},{transform:'translateY(0px)'}], -height, 0);
}

function updateStoryWindow(scrollPosition) {
  const {height, zoomStart, zoomEnd} = layout.symbol;
  const fraction = layout.reduced ? 1 : clamp((scrollPosition - zoomStart) / Math.max(1, zoomEnd - zoomStart));
  contractStory.toggleAttribute('data-reveal-complete', fraction >= 1);
  contractStory.toggleAttribute('data-revealing', fraction < 1 && scrollPosition + layout.viewport > layout.story.top);
  contractStory.toggleAttribute('data-content-visible', fraction > .78);
  if (!storyTimeline && storyAnimations.length) {
    for (const animation of storyAnimations.slice(0, -1)) animation.currentTime = fraction * 1000;
    storyAnimations.at(-1).currentTime = clamp(1 + (scrollPosition - layout.story.top) / height) * 1000;
  }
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
  const {viewport,hero,story,reduced}=layout;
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
  if (story && y + viewport > story.top &&
      (y < story.top + story.height || !contractStory.hasAttribute('data-reveal-complete'))) updateStoryWindow(y);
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
  new ResizeObserver(measureLayout).observe(document.body);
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
window.addEventListener('resize', watchHeaderContrast);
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
