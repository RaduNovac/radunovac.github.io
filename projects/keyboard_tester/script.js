// Legends per country, one string per key: "shifted base" or a single label, in physical order.
// number row (13) | top row Q.. (12) | home row A.. (11) | bottom row Z.. (10) | ISO extra: [next to Enter, next to left Shift]
const pair = k => k.length === 3 && k[1] === '_' ? `${k[0]}\n${k[2]}` : k;
const row = s => s.split(' ').map(pair);
const L = {
  it: { std: 'iso',
    n: row('|_\\ !_1 "_2 £_3 $_4 %_5 &_6 /_7 (_8 )_9 =_0 ?_\' ^_ì'),
    t: row('Q W E R T Y U I O P é_è *_+'), h: row('A S D F G H J K L ç_ò °_à'),
    b: row('Z X C V B N M ;_, :_. __-'), x: ['§_ù', '>_<'] },
  us: { std: 'ansi',
    n: row('~_` !_1 @_2 #_3 $_4 %_5 ^_6 &_7 *_8 (_9 )_0 __- +_='),
    t: row('Q W E R T Y U I O P {_[ }_]'), h: row('A S D F G H J K L :_; "_\''),
    b: row('Z X C V B N M <_, >_. ?_/'), x: ['|_\\', '|_\\'] },
  uk: { std: 'iso',
    n: row('¬_` !_1 "_2 £_3 $_4 %_5 ^_6 &_7 *_8 (_9 )_0 __- +_='),
    t: row('Q W E R T Y U I O P {_[ }_]'), h: row('A S D F G H J K L :_; @_\''),
    b: row('Z X C V B N M <_, >_. ?_/'), x: ['~_#', '|_\\'] },
  de: { std: 'iso',
    n: row('°_^ !_1 "_2 §_3 $_4 %_5 &_6 /_7 (_8 )_9 =_0 ?_ß `_´'),
    t: row('Q W E R T Z U I O P Ü *_+'), h: row('A S D F G H J K L Ö Ä'),
    b: row('Y X C V B N M ;_, :_. __-'), x: ['\'_#', '>_<'] },
  fr: { std: 'iso',
    n: row('² 1_& 2_é 3_" 4_\' 5_( 6_- 7_è 8__ 9_ç 0_à °_) +_='),
    t: row('A Z E R T Y U I O P ¨_^ £_$'), h: row('Q S D F G H J K L M %_ù'),
    b: row('W X C V B N ?_, ._; /_: §_!'), x: ['µ_*', '>_<'] },
  es: { std: 'iso',
    n: row('ª_º !_1 "_2 ·_3 $_4 %_5 &_6 /_7 (_8 )_9 =_0 ?_\' ¿_¡'),
    t: row('Q W E R T Y U I O P ^_` *_+'), h: row('A S D F G H J K L Ñ ¨_´'),
    b: row('Z X C V B N M ;_, :_. __-'), x: ['Ç', '>_<'] }
};
// Names of the special keys in each country
const NAMES = {
  it: ['Stamp', 'Bloc\nScorr', 'Pausa', 'Ins', '↖', 'Pag ↑', 'Canc', 'Fine', 'Pag ↓', 'Ctrl', 'Alt Gr', 'Invio', 'Bloc\nNum'],
  us: ['PrtSc', 'Scroll\nLock', 'Pause', 'Insert', 'Home', 'PgUp', 'Delete', 'End', 'PgDn', 'Ctrl', 'Alt', 'Enter', 'Num\nLock'],
  uk: ['PrtSc', 'Scroll\nLock', 'Pause', 'Insert', 'Home', 'PgUp', 'Delete', 'End', 'PgDn', 'Ctrl', 'Alt Gr', 'Enter', 'Num\nLock'],
  de: ['Druck', 'Rollen', 'Pause', 'Einfg', 'Pos 1', 'Bild ↑', 'Entf', 'Ende', 'Bild ↓', 'Strg', 'Alt Gr', 'Enter', 'Num'],
  fr: ['Impr', 'Arrêt\ndéfil', 'Pause', 'Inser', '↖', 'Pg ↑', 'Suppr', 'Fin', 'Pg ↓', 'Ctrl', 'Alt Gr', 'Entrée', 'Verr\nNum'],
  es: ['Impr\nPant', 'Bloq\nDespl', 'Pausa', 'Insert', 'Inicio', 'Re Pág', 'Supr', 'Fin', 'Av Pág', 'Ctrl', 'Alt Gr', 'Intro', 'Bloq\nNum']
};

function buildKeys(country, std, size) {
  const c = L[country], n = NAMES[country], iso = std === 'iso', keys = [];
  const add = (code, label, x, y, w = 1, h = 1, cls = '') => keys.push({ code, label, x, y, w, h, cls });
  const seq = (codes, labels, x, y) => codes.forEach((code, i) => add(code, labels[i], x + i, y));
  const compact = size === 'compact';
  const top = compact ? 0 : 1.25; // y of the number row

  if (!compact) {
    add('Escape', 'Esc', 0, 0);
    for (let i = 1; i <= 12; i++) add('F' + i, 'F' + i, 1 + i + Math.floor((i - 1) / 4) * 0.5, 0);
  }
  seq(['Backquote', ...'1234567890'.split('').map(d => 'Digit' + d), 'Minus', 'Equal'], c.n, 0, top);
  if (compact) Object.assign(keys[0], { code: 'Escape', label: 'Esc' });
  add('Backspace', '⌫', 13, top, 2);
  add('Tab', 'Tab', 0, top + 1, 1.5);
  seq([...'QWERTYUIOP'.split('').map(l => 'Key' + l), 'BracketLeft', 'BracketRight'], c.t, 1.5, top + 1);
  add('CapsLock', 'Caps\nLock', 0, top + 2, 1.75);
  seq([...'ASDFGHJKL'.split('').map(l => 'Key' + l), 'Semicolon', 'Quote'], c.h, 1.75, top + 2);
  if (iso) {
    add('Backslash', pair(c.x[0]), 12.75, top + 2);
    add('Enter', n[11], 13.5, top + 1, 1.5, 2, 'iso-enter');
    add('ShiftLeft', '⇧ Shift', 0, top + 3, 1.25);
    add('IntlBackslash', pair(c.x[1]), 1.25, top + 3);
  } else {
    add('Backslash', pair(c.x[0]), 13.5, top + 1, 1.5);
    add('Enter', n[11], 12.75, top + 2, 2.25);
    add('ShiftLeft', '⇧ Shift', 0, top + 3, 2.25);
  }
  seq([...'ZXCVBNM'.split('').map(l => 'Key' + l), 'Comma', 'Period', 'Slash'], c.b, 2.25, top + 3);
  add('ShiftRight', '⇧ Shift', 12.25, top + 3, 2.75);
  [['ControlLeft', n[9]], ['MetaLeft', '⊞'], ['AltLeft', 'Alt'], ['Space', ''], ['AltRight', n[10]], ['MetaRight', '⊞'], ['ContextMenu', '☰'], ['ControlRight', n[9]]]
    .reduce((x, [code, label]) => { const w = code === 'Space' ? 6.25 : 1.25; add(code, label, x, top + 4, w); return x + w; }, 0);

  if (!compact) {
    ['PrintScreen', 'ScrollLock', 'Pause'].forEach((code, i) => add(code, n[i], 15.25 + i, 0));
    ['Insert', 'Home', 'PageUp'].forEach((code, i) => add(code, n[3 + i], 15.25 + i, top));
    ['Delete', 'End', 'PageDown'].forEach((code, i) => add(code, n[6 + i], 15.25 + i, top + 1));
    add('ArrowUp', '↑', 16.25, top + 3);
    ['ArrowLeft', 'ArrowDown', 'ArrowRight'].forEach((code, i) => add(code, ['←', '↓', '→'][i], 15.25 + i, top + 4));
  }
  if (size === 'full') {
    const x = 18.5, dec = country === 'us' || country === 'uk' ? '.' : ',';
    add('NumLock', n[12], x, top); add('NumpadDivide', '/', x + 1, top); add('NumpadMultiply', '*', x + 2, top); add('NumpadSubtract', '-', x + 3, top);
    [[7, 8, 9], [4, 5, 6], [1, 2, 3]].forEach((r, y) => r.forEach((d, i) => add('Numpad' + d, String(d), x + i, top + 1 + y)));
    add('NumpadAdd', '+', x + 3, top + 1, 1, 2);
    add('NumpadEnter', n[11], x + 3, top + 3, 1, 2);
    add('Numpad0', '0', x, top + 4, 2); add('NumpadDecimal', dec, x + 2, top + 4);
  }
  return { keys, width: { full: 22.5, tkl: 18.25, compact: 15 }[size], height: top + 5 };
}

const $ = id => document.getElementById(id);
const board = $('keyboard');
let els = new Map();
const tested = new Set();

function updateCount() {
  $('count').textContent = `${[...tested].filter(c => els.has(c)).length} / ${els.size}`;
}

function render() {
  const { keys, width, height } = buildKeys($('country').value, $('standard').value, $('size').value);
  board.style.aspectRatio = `${width} / ${height}`;
  board.style.setProperty('--fs', 22 / width);
  board.style.minWidth = `${width * 34}px`;
  els = new Map(keys.map(k => {
    const el = document.createElement('div');
    el.className = `key ${k.cls}${tested.has(k.code) ? ' tested' : ''}`;
    el.style.cssText = `left:${k.x / width * 100}%;top:${k.y / height * 100}%;width:${k.w / width * 100}%;height:${k.h / height * 100}%`;
    el.append(document.createElement('span'));
    el.firstChild.textContent = k.label;
    return [k.code, el];
  }));
  board.replaceChildren(...els.values());
  updateCount();
}

function press(e, down) {
  // Leave the menus and links usable with the keyboard
  if (e.target.closest?.('select, a, button')) return;
  // Stop Tab, F5, arrows, space... from acting on the page while testing
  e.preventDefault();
  const el = els.get(e.code);
  if (down) {
    $('lastKey').textContent = e.key === ' ' ? 'Space' : e.key;
    $('lastCode').textContent = e.code || '—';
  }
  if (!el) return;
  el.classList.toggle('down', down);
  el.classList.add('tested');
  tested.add(e.code);
  // Some systems send only keyup for Print Screen
  if (!down && e.code === 'PrintScreen') { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 150); }
  updateCount();
}

const release = () => els.forEach(el => el.classList.remove('down'));
document.addEventListener('keydown', e => press(e, true));
document.addEventListener('keyup', e => {
  press(e, false);
  if (e.key === 'Meta') release(); // macOS drops keyup events while Cmd is held
});
window.addEventListener('blur', release);

$('country').addEventListener('change', e => { $('standard').value = L[e.target.value].std; tested.clear(); render(); e.target.blur(); });
['standard', 'size'].forEach(id => $(id).addEventListener('change', e => { render(); e.target.blur(); }));
$('reset').addEventListener('click', e => {
  tested.clear(); render();
  $('lastKey').textContent = $('lastCode').textContent = '—';
  e.currentTarget.blur();
});
render();

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
