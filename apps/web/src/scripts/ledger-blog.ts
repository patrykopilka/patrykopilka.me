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
// The Byte lab's nested heading names the section but has no contents link.
const sections = Array.from(document.querySelectorAll<HTMLAnchorElement>('.contents nav a[href^="#"]')).flatMap(link => {
  const target = document.getElementById(link.getAttribute('href')!.slice(1));
  return target ? [{ link, target }] : [];
});
let current = -1;

function progress() {
  if (!progressBar && !sections.length) return;
  const height = document.documentElement.scrollHeight - window.innerHeight;
  // Anchors land 53–63px down. Check the current and adjacent destinations
  // against one reading line, even when several short chapters fit onscreen.
  const line = 80;
  let next = current;
  while (next >= 0 && sections[next].target.getBoundingClientRect().top > line) next--;
  while (next + 1 < sections.length && sections[next + 1].target.getBoundingClientRect().top <= line) next++;

  // At the bottom, multiple anchors can land at the same scroll position.
  if (window.scrollY >= height - 1) {
    const requested = sections.findIndex(({ target }) =>
      target.matches(':target') && target.getBoundingClientRect().top >= 0);
    if (requested !== -1) next = requested;
    else if (height > 0) next = sections.length - 1;
  }

  if (progressBar) {
    progressBar.style.width = (article && height > 0 ? Math.min(100, Math.max(0, window.scrollY / height * 100)) : 0) + '%';
  }
  if (next === current) return;
  sections[current]?.link.classList.remove('current');
  sections[current]?.link.removeAttribute('aria-current');
  sections[next]?.link.classList.add('current');
  sections[next]?.link.setAttribute('aria-current', 'location');
  current = next;
}
window.addEventListener('scroll', progress, { passive: true });
window.addEventListener('resize', progress);
window.addEventListener('hashchange', progress);
progress();
