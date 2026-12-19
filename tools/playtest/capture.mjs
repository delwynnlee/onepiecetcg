import { domToPng } from './renderer.mjs';

const cardId = id => /^[A-Z0-9]{1,6}-\d{3}(?:_[a-zA-Z0-9]+)?$/.test(id) ? id : undefined;
const views = new Set(['voyage','daily','battle','report','course','logbook','basics','tutorial',
  'challenge','training','guide','cards','setup','turn','don','quiz','resources']);

export function context() {
  const section = document.querySelector('.site-header [aria-current]')?.textContent || 'Log Pose';
  const hash = location.hash.slice(1);
  const card = cardId(new URLSearchParams(hash).get('card') || hash.split('try=')[1]);
  const route = views.has(hash) ? hash : undefined;
  const panel = document.querySelector('#workshop[open]') ? 'Deck workshop' :
    document.querySelector('#insp:not([hidden])') ? 'Card inspector' :
    document.querySelector('dialog[open]') ? 'Dialog' : undefined;
  // A broken game state is itself worth reporting.
  let info;
  try { info = window.playtestGame?.state() || {}; }
  catch { info = { stateUnavailable:true }; }
  const detail = panel || info.battle?.mode || info.voyage?.phase || route;
  const page = detail && detail.toLowerCase()!==section.toLowerCase() ? section+' · '+detail : section;
  return { page, route, card, ...info, theme:document.documentElement.dataset.theme,
    captured:new Date().toISOString(), viewport:{width:innerWidth,height:innerHeight,scale:devicePixelRatio,
      scrollX,scrollY} };
}

export async function capture({viewport},publicGame=false) {
  const {width,height,scrollY:y,scrollX:x} = viewport;
  const hidden = window.playtestGame?.privateNames() || [];
  const query = document.querySelector('#q')?.value;
  if (query) hidden.push(query);
  const rect = document.querySelector('dialog[open]')?.getBoundingClientRect();
  const sourceHeight = document.body.offsetHeight;
  const png = await domToPng(document.body, {
    width, height, scale:Math.min(1,1600/Math.max(width,height),Math.sqrt((publicGame?520000:1320000)/(width*height))),
    // The grain pattern embeds a filter inside a data SVG. Its local
    // fragment is not an external image for the renderer to fetch.
    fetchFn:async url => /(^|\/)%23n$/.test(url) ? 'data:,' : false,
    timeout:2600, features:{restoreScrollPosition:true},
    style:{margin:'0',height:sourceHeight+'px',transform:'translate('+(-x)+'px,'+(-y)+'px)'},
    backgroundColor:getComputedStyle(document.documentElement).backgroundColor,
    filter(node) {
      if (!(node instanceof Element)) return true;
      if (node.matches('[data-playtest],script,iframe,style,noscript,[hidden],dialog:not([open])')) return false;
      if (node.tagName==='IMG') {
        const box=node.getBoundingClientRect();
        if (box.bottom<0 || box.top>height || box.right<0 || box.left>width) return false;
      }
      return true;
    },
    onCloneNode(copy) {
      for (const field of copy.querySelectorAll('input,textarea,[contenteditable],.wk-deck b,.wk-choose h3,#wk-preview h3,#ac')) {
        field.style.setProperty('visibility','hidden','important');
      }
      const walker = document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        for (const text of hidden) if (walker.currentNode.data.includes(text))
          walker.currentNode.data = walker.currentNode.data.replaceAll(text,'•••');
      }
      for (const child of copy.children) {
        if (child.style?.position==='fixed') child.style.translate = x+'px '+y+'px';
      }
      const modal=copy.querySelector('dialog[open]');
      if (modal && rect) {
        modal.style.cssText += ';position:absolute!important;inset:auto!important;top:'+(rect.top+y)+'px!important;left:'+
          (rect.left+x)+'px!important;z-index:10000!important;margin:0!important;translate:none!important;';
      }
    }
  });
  if (!png.startsWith('data:image/png;base64,') || png.length < 1000 || png.length>(publicGame?3000000:8200000))
    throw Error('No usable screenshot');
  return png;
}
