const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function carouselGeometry(offset: number) {
  const distance = Math.abs(offset);
  return {
    x: 87 * offset,
    y: 20 * offset,
    rotation: 12.5 * offset,
    size: Math.max(.68, 1 - .085 * distance),
    alpha: Math.max(.27, 1 - .29 * distance),
    layer: 500 - Math.round(distance * 100),
  };
}

export function carouselWheel(
  position: number, delta: number, count: number,
) {
  const next = clamp(position + delta, 0, count - 1);
  return { next, consume: next !== position };
}

function revealZoomedCard(card: HTMLButtonElement, viewport: VisualViewport) {
  // scrollIntoView can pan the visual viewport even when the whole document
  // fits the layout viewport. Show the caption or just its title if needed.
  const caption = card.querySelector<HTMLElement>('.card-caption') ?? card;
  const box = card.getBoundingClientRect();
  let target: HTMLElement = card;
  if (box.width > viewport.width || box.height > viewport.height) {
    target = caption.getBoundingClientRect().height <= viewport.height
      ? caption : caption.querySelector('strong') ?? caption;
  }
  // Leave room for pixel rounding at the start of an oversized line of text.
  const wide = target.getBoundingClientRect().width > viewport.width;
  const margin = target.style.scrollMarginInlineStart;
  if (wide) target.style.scrollMarginInlineStart = '1px';
  target.scrollIntoView({ inline: wide ? 'start' : 'center', block: 'center', behavior: 'instant' });
  if (wide) target.style.scrollMarginInlineStart = margin;
}

export function setupProjectCarousel(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-carousel-stage]');
  const controls = root.querySelector<HTMLElement>('[data-carousel-controls]');
  const previous = root.querySelector<HTMLButtonElement>('[data-carousel-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-carousel-next]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-matrix-toggle]');
  const count = root.querySelector<HTMLElement>('[data-carousel-count]');
  const selection = root.querySelector<HTMLElement>('[data-carousel-selection]');
  const cards = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-carousel-card]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-carousel-panel]'));
  if (!stage || !controls || !previous || !next || !count || !cards.length || cards.length !== panels.length) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const final = cards.length - 1;
  const initial = Number(root.dataset.initialIndex);
  let selected = Number.isInteger(initial) ? clamp(initial, 0, final) : 0;
  let position = selected;
  let target = selected;
  let wheelTarget = selected;
  let frame = 0;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  let wheelPending = false;
  let suppressClick = false;
  let pointer: { id: number; touch: boolean; startX: number; startY: number; base: number; width: number; dragging: boolean } | undefined;

  const render = () => {
    cards.forEach((card, index) => {
      const g = carouselGeometry(index - position);
      card.style.setProperty('--shift-x', `${g.x}%`);
      card.style.setProperty('--shift-y', `${g.y}%`);
      card.style.setProperty('--tilt', `${g.rotation}deg`);
      card.style.setProperty('--size', String(g.size));
      card.style.setProperty('--shade', String(g.alpha));
      card.style.setProperty('--layer', String(g.layer));
    });
  };
  const draw = () => {
    frame = 0;
    if (motion.matches || Math.abs(target - position) < .0015) {
      position = target;
    } else {
      position += (target - position) * (pointer?.dragging ? .34 : .20);
      frame = requestAnimationFrame(draw);
    }
    render();
  };
  const move = (value: number) => {
    target = clamp(value, 0, final);
    if (motion.matches) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      position = target;
      render();
    } else if (!frame) {
      frame = requestAnimationFrame(draw);
    }
  };
  const updateSelected = (index: number, focus = false) => {
    const nextIndex = clamp(index, 0, final);
    const active = document.activeElement;
    const changed = nextIndex !== selected;
    const restoreFocus = changed && active && (
      panels[selected].contains(active) || stage.contains(active)
      || (active === previous && nextIndex === 0) || (active === next && nextIndex === final)
    );
    selected = nextIndex;
    cards.forEach((card, i) => {
      card.setAttribute('aria-pressed', String(i === selected));
      // Only the centered card is fully visible at every viewport width.
      card.tabIndex = i === selected ? 0 : -1;
      panels[i].hidden = i !== selected;
    });
    previous.disabled = selected === 0;
    next.disabled = selected === final;
    const label = `${String(selected + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
    if (count.textContent !== label) count.textContent = label;
    if (selection && changed) {
      const name = panels[selected].querySelector('h2')?.textContent;
      selection.textContent = `${name}, project ${selected + 1} of ${cards.length}`;
    }
    if (focus || restoreFocus) cards[selected].focus({ preventScroll: true });
  };
  const cancelWheel = () => {
    clearTimeout(wheelTimer);
    wheelPending = false;
  };
  // While a card is moving, let the next user action take over scrolling.
  let revealFrame = 0;
  const cancelReveal = () => {
    if (revealFrame) cancelAnimationFrame(revealFrame);
    revealFrame = 0;
  };
  document.addEventListener('keydown', event => {
    // A modifier alone leaves focus in place. The next key (e.g. Shift+Tab) can still take over.
    if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) return;
    cancelReveal();
  }, true);
  document.addEventListener('wheel', cancelReveal, { capture: true, passive: true });
  const revealSelected = () => {
    const card = cards[selected];
    // Tab can leave a pending smooth scroll. Wait at least one frame.
    revealFrame = requestAnimationFrame(function reveal() {
      revealFrame = 0;
      if (document.activeElement !== card || pointer || wheelPending) return;
      const viewport = window.visualViewport;
      if (viewport && viewport.scale > 1) {
        // Native panning follows the transformed bounds, so wait for the
        // selected card to reach its resting position.
        if (frame) revealFrame = requestAnimationFrame(reveal);
        else revealZoomedCard(card, viewport);
        return;
      }
      const top = stage.getBoundingClientRect().top + card.offsetTop - (viewport?.offsetTop ?? 0);
      const room = (viewport?.height ?? window.innerHeight) - card.offsetHeight;
      // Allow for rounding and keep the caption visible on very short screens.
      const inset = clamp(room / 2, 0, 1);
      const visibleTop = Math.min(Math.max(top, inset), room - inset);
      window.scrollBy({ top: top - visibleTop, behavior: 'instant' });
    });
  };
  const cancelPointer = () => {
    const p = pointer;
    if (!p) return;
    pointer = undefined; // clear first, so lostpointercapture finds nothing to finish
    // A held press can still click the old card, even before a drag starts.
    suppressClick = true;
    if (!p.dragging) return;
    delete root.dataset.dragging;
    if (stage.hasPointerCapture(p.id)) stage.releasePointerCapture(p.id);
  };
  const pick = (index: number, event?: KeyboardEvent | MouseEvent) => {
    cancelReveal();
    cancelWheel();
    // A pending wheel timer may finish after a newer press has started.
    if (event) cancelPointer();
    const shortcut = event?.type === 'keydown';
    updateSelected(index, shortcut);
    wheelTarget = selected;
    move(selected);
    if (shortcut || event?.detail === 0) revealSelected();
  };

  root.addEventListener('focusin', ({ target, relatedTarget }) => {
    const viewport = window.visualViewport;
    if (!toggle || !viewport || viewport.scale <= 1) return;
    const card = cards[selected];
    if (target === toggle && relatedTarget === card && toggle.matches(':focus-visible')) {
      // Chrome can scroll vertically on Shift+Tab but leave most of the toggle offscreen.
      cancelReveal();
      toggle.scrollIntoView({ inline: 'center', block: 'center', behavior: 'instant' });
    } else if (target === card && relatedTarget === toggle && card.matches(':focus-visible')) {
      // Tabbing back can leave just the edge of the card in view.
      revealSelected();
    }
  });

  cards.forEach((card, index) => card.addEventListener('click', (event) => {
    // A keyboard activation (detail 0) can arrive before the canceled pointer's click.
    if (suppressClick && event.detail !== 0) {
      suppressClick = false;
      return;
    }
    pick(index, event);
  }));
  previous.addEventListener('click', event => pick(selected - 1, event));
  next.addEventListener('click', event => pick(selected + 1, event));
  root.addEventListener('keydown', (event) => {
    if (!(event.target instanceof Element) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.target.closest('[data-carousel-stage], [data-carousel-controls]')) return;
    const index = event.key === 'ArrowLeft' ? selected - 1
      : event.key === 'ArrowRight' ? selected + 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? final : null;
    if (index === null) return;
    event.preventDefault();
    pick(index, event);
  });

  stage.addEventListener('wheel', (event) => {
    if (pointer?.dragging || event.ctrlKey || event.metaKey || event.shiftKey || !event.cancelable) return;
    const dx = event.deltaX;
    const dy = event.deltaY;
    const largest = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    const start = wheelPending ? wheelTarget : target;
    const result = carouselWheel(start, clamp(largest * unit / 290, -.9, .9), cards.length);
    if (!result.consume) return; // let page scroll naturally at either end
    event.preventDefault();
    wheelPending = true;
    wheelTarget = result.next;
    if (!motion.matches) move(wheelTarget);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      const step = wheelTarget - selected;
      // A short mouse-wheel notch still selects a neighbor. Continuous touchpad
      // and precision-wheel gestures can travel more than one card.
      const destination = Math.abs(step) > .065
        ? selected + Math.sign(step) * Math.max(1, Math.round(Math.abs(step))) : selected;
      pick(destination);
    }, 125);
  }, { passive: false });

  stage.addEventListener('pointerdown', (event) => {
    if (pointer || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    pointer = {
      id: event.pointerId, touch: event.pointerType === 'touch', startX: event.clientX, startY: event.clientY,
      base: target, width: Math.max(120, cards[selected].offsetWidth * .81), dragging: false,
    };
  });
  stage.addEventListener('pointermove', (event) => {
    const p = pointer;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.startX;
    const dy = event.clientY - p.startY;
    if (!p.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { pointer = undefined; return; }
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
      cancelWheel();
      p.dragging = true;
      stage.setPointerCapture(event.pointerId);
      root.dataset.dragging = '';
    }
    if (!motion.matches) move(p.base - dx / p.width);
  });
  // Chrome can treat a fast swipe as a native fling and consume the next tap.
  // Only claim movement once this carousel owns a single-finger horizontal drag.
  stage.addEventListener('touchmove', (event) => {
    const p = pointer;
    if (!p?.touch || !p.dragging || !event.cancelable || event.touches.length !== 1) return;
    // The first touchmove can arrive after a sideways nudge turned into a scroll.
    const { clientX, clientY } = event.touches[0];
    if (Math.abs(clientX - p.startX) > Math.abs(clientY - p.startY)) event.preventDefault();
  }, { passive: false });

  const finish = (id: number, endX?: number) => {
    const p = pointer;
    if (!p || p.id !== id) return;
    pointer = undefined;
    suppressClick = p.dragging || endX === undefined;
    if (!p.dragging) return;
    delete root.dataset.dragging;
    const displacement = endX === undefined ? 0 : (p.startX - endX) / p.width;
    const index = Math.abs(displacement) < .14 ? selected
      : selected + Math.sign(displacement) * Math.max(1, Math.round(Math.abs(displacement)));
    if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    pick(index);
  };
  // A pinch may start outside the stage and need not send pointercancel.
  document.addEventListener('pointerdown', event => {
    cancelReveal();
    if (pointer?.touch && event.pointerType === 'touch' && !event.isPrimary) finish(pointer.id);
  }, true);
  stage.addEventListener('pointerup', event => finish(event.pointerId, event.clientX));
  stage.addEventListener('pointercancel', event => finish(event.pointerId));
  stage.addEventListener('lostpointercapture', (event) => {
    // Touch starts with implicit capture on the hit card or its child. When
    // the stage takes over, that child's loss bubbles here; the stage has not
    // lost capture, so the gesture must continue.
    if (event.target === stage) finish(event.pointerId);
  });
  stage.addEventListener('pointerleave', event => {
    if (pointer && pointer.id === event.pointerId && !pointer.dragging) pointer = undefined;
  });
  stage.addEventListener('dragstart', event => event.preventDefault());
  motion.addEventListener('change', () => move(target));

  render();
  updateSelected(selected);
  controls.hidden = false;
  root.dataset.ready = '';
}
