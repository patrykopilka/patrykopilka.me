import { decodeHex } from './byte-order';

const lab = document.querySelector<HTMLElement>('[data-byte-lab]');
if (lab) {
  const input = lab.querySelector<HTMLInputElement>('#hex-input')!;
  const reset = lab.querySelector<HTMLButtonElement>('#reset-value')!;
  const prefix = lab.querySelector<HTMLElement>('#hex-prefix')!;
  const help = lab.querySelector<HTMLElement>('#hex-help')!;
  const error = lab.querySelector<HTMLElement>('#hex-error')!;
  const big = lab.querySelectorAll('#big-bytes b');
  const little = lab.querySelectorAll('#little-bytes b');
  const decimal = lab.querySelector('#decimal-value')!;
  const message = lab.querySelector('#lab-result')!;

  function updateLab() {
    const result = decodeHex(input.value);
    prefix.hidden = /^0x/i.test(input.value.trim());
    error.hidden = !!result;
    input.setAttribute('aria-invalid', String(!result));
    input.setAttribute('aria-describedby', result ? 'hex-help' : 'hex-help hex-error');
    big.forEach((cell, index) => { cell.textContent = result?.bytes[index] ?? '—'; });
    little.forEach((cell, index) => { cell.textContent = result?.reversed[index] ?? '—'; });
    decimal.textContent = result?.value.toLocaleString('en-US') ?? '—';
    message.textContent = result?.comparison ?? '';
  }

  input.addEventListener('input', updateLab);
  reset.addEventListener('click', () => {
    input.value = input.defaultValue;
    updateLab();
    input.focus();
  });
  input.readOnly = false;
  reset.hidden = false;
  help.textContent = 'Enter 1–8 hex digits. The 0x prefix is optional.';
  if (input.value !== input.defaultValue) updateLab();
}

let toastTimeout:ReturnType<typeof setTimeout>;
function toast(text:string){const el=document.querySelector<HTMLElement>('#toast');if(!el)return;el.textContent=text;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),2500);}
document.querySelectorAll<HTMLElement>('.article-body pre').forEach((pre,index)=>{
 const code=pre.querySelector('code');if(!code)return;
 const wrapper=document.createElement('div');wrapper.className='code-block';
 const header=document.createElement('div');header.className='code-header';const label=document.createElement('span');label.textContent='EXAMPLE';
 const button=document.createElement('button');button.className='copy-code';button.textContent='Copy code';button.type='button';button.setAttribute('aria-label',`Copy code example ${index+1}`);
 header.append(label,button);pre.before(wrapper);wrapper.append(header,pre);
 button.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(code.textContent??'');toast('Code copied');}catch{const selection=window.getSelection();const range=document.createRange();range.selectNodeContents(code);selection?.removeAllRanges();selection?.addRange(range);toast('Code selected. Use your copy shortcut.');}});
});

const article = document.querySelector('.article-body');
const progressBar = document.querySelector<HTMLElement>('#reading-progress');
const contents = document.querySelector<HTMLElement>('.reading-layout > .contents > nav');
// Read in article order. The lab can move independently of its contents link,
// and its internal title is not a section of its own.
const links = new Map(Array.from(
  contents?.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [],
  link => [link.getAttribute('href')!.slice(1), link],
));
const sections = Array.from(article?.querySelectorAll<HTMLElement>(
  'h2[data-article-section][id], section[data-byte-lab][id]',
) ?? []).flatMap(target => {
  const link = links.get(target.id);
  return link ? [{ link, target }] : [];
});
let current = -1;

function visibleTop(target: HTMLElement) {
  // A hidden heading can report top=0 at every scroll position.
  if (target.closest('[hidden], [inert], [aria-hidden="true" i]')) return null;
  const visible = target.checkVisibility?.({ visibilityProperty: true }) ?? target.getClientRects().length;
  return visible ? target.getBoundingClientRect().top : null;
}

function revealCurrentLink() {
  const link = sections[current]?.link;
  if (!link || !contents || document.documentElement.dataset.fontsReady === undefined) return;
  // Keep keyboard focus visible while someone explores other entries.
  if (contents.contains(document.activeElement) && document.activeElement !== link) return;
  if (contents.scrollHeight <= contents.clientHeight) return;

  // scrollIntoView would also move the article. Pan only the contents panel.
  const bounds = contents.getBoundingClientRect();
  const row = link.getBoundingClientRect();
  if (row.top < bounds.top) contents.scrollTop += Math.floor(row.top - bounds.top);
  else if (row.bottom > bounds.bottom) contents.scrollTop += Math.ceil(row.bottom - bounds.bottom);
}

function progress(layoutChanged = false) {
  if (!progressBar && !sections.length) return;
  const height = document.documentElement.scrollHeight - window.innerHeight;
  // Anchors land 53–63px down. Check the current and adjacent destinations
  // against one reading line, even when several short chapters fit onscreen.
  const line = 80;
  let next = current;
  if (window.scrollY >= height - 1) {
    // Several anchors can land at the bottom. Prefer the requested one
    // while it is in view, otherwise use the last visible destination.
    next = -1;
    for (let i = sections.length - 1; i >= 0; i--) {
      const { target } = sections[i];
      const top = visibleTop(target);
      if (top === null) continue;
      if (next === -1 && (height > 0 || top <= line)) next = i;
      if (top < 0) break;
      if (target.matches(':target')) { next = i; break; }
    }
  } else {
    while (next >= 0 && (visibleTop(sections[next].target) ?? Infinity) > line) next--;
    for (let i = next + 1; i < sections.length; i++) {
      const top = visibleTop(sections[i].target);
      if (top === null) continue;
      if (top > line) break;
      next = i;
    }
  }

  if (progressBar) {
    progressBar.style.width = (article && height > 0 ? Math.min(100, Math.max(0, window.scrollY / height * 100)) : 0) + '%';
  }
  const changed = next !== current;
  if (changed) {
    sections[current]?.link.classList.remove('current');
    sections[current]?.link.removeAttribute('aria-current');
    sections[next]?.link.classList.add('current');
    sections[next]?.link.setAttribute('aria-current', 'location');
    current = next;
  }
  if (changed || layoutChanged) revealCurrentLink();
}
window.addEventListener('scroll', () => progress(), { passive: true });
window.addEventListener('resize', () => progress(true));
window.addEventListener('hashchange', () => progress(true));
contents?.addEventListener('focusout', () => requestAnimationFrame(revealCurrentLink));
progress();

// Let native fragment navigation follow layout shifts. A smooth scroll or a
// programmatic panel scroll during font loading can lock in the old position.
document.fonts.ready.then(() => {
  document.documentElement.dataset.fontsReady = '';
  progress(true);
});
