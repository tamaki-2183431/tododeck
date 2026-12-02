/* ToDoDeck - 仮カード画像ジェネレータ（ジャンルカラー背景 + 動物シルエットSVG）
 * 本番カードは後日差し替え。CARD_ART(card) が dataURL(SVG) を返す。
 */
'use strict';

/* 簡易シルエットパス（座標は 300x300 のキャンバス想定）。
 * 認識できればよい仮素材のため、座り姿勢の基本形を動物ごとに変形させている。 */
const ANIMAL_ART = {
  cat:      { ear: 'cat',  tail: 'long',  ears: 'M108 118 L118 78 L142 106 Z M192 118 L182 78 L158 106 Z' },
  rabbit:   { ear: 'long', tail: 'puff',  ears: 'M122 112 L112 48 L142 96 Z M178 112 L188 48 L158 96 Z' },
  bear:     { ear: 'tiny', tail: 'stub',  ears: 'M104 128 a26 26 0 1 1 44 -14 Z M196 128 a26 26 0 1 0 -44 -14 Z' },
  dog:      { ear: 'drop', tail: 'up',    ears: 'M112 122 Q100 170 126 168 Q134 140 136 116 Z M188 122 Q200 170 174 168 Q166 140 164 116 Z' },
  panda:    { ear: 'tiny', tail: 'stub',  ears: 'M104 130 a24 24 0 1 1 40 -12 Z M196 130 a24 24 0 1 0 -40 -12 Z' },
  fox:      { ear: 'fox',  tail: 'fluff', ears: 'M104 116 L100 58 L140 100 Z M196 116 L200 58 L160 100 Z' },
  squirrel: { ear: 'tiny', tail: 'big',   ears: 'M108 132 a20 20 0 1 1 36 -10 Z M192 132 a20 20 0 1 0 -36 -10 Z' },
  hedgehog: { ear: 'tiny', tail: 'none',  ears: 'M116 140 a16 16 0 1 1 30 -8 Z M184 140 a16 16 0 1 0 -30 -8 Z' },
  raccoon:  { ear: 'tiny', tail: 'ring',  ears: 'M106 130 a22 22 0 1 1 38 -12 Z M194 130 a22 22 0 1 0 -38 -12 Z' },
  bird:     { ear: 'none', tail: 'feather', ears: 'M140 112 Q150 84 162 110 Z' },
  owl:      { ear: 'horn', tail: 'none',  ears: 'M112 122 L118 88 L138 112 Z M188 122 L182 88 L162 112 Z' },
  mouse:    { ear: 'big',  tail: 'thin',  ears: 'M108 130 a24 24 0 1 1 44 -16 Z M192 130 a24 24 0 1 0 -44 -16 Z' },
  sheep:    { ear: 'tiny', tail: 'stub',  ears: 'M106 134 a18 18 0 1 1 34 -10 Z M194 134 a18 18 0 1 0 -34 -10 Z' },
  monkey:   { ear: 'tiny', tail: 'long',  ears: 'M106 132 a20 20 0 1 1 36 -12 Z M194 132 a20 20 0 1 0 -36 -12 Z' },
  deer:     { ear: 'side', tail: 'stub',  ears: 'M108 124 Q84 108 76 84 Q104 92 120 110 Z M192 124 Q216 108 224 84 Q196 92 180 110 Z' },
  penguin:  { ear: 'none', tail: 'feather', ears: 'M138 116 Q150 96 162 116 Z' },
  hamster:  { ear: 'tiny', tail: 'stub',  ears: 'M110 134 a18 18 0 1 1 32 -10 Z M190 134 a18 18 0 1 0 -32 -10 Z' },
  frog:     { ear: 'none', tail: 'none',  ears: 'M118 120 a16 16 0 1 1 26 -12 Z M182 120 a16 16 0 1 0 -26 -12 Z' },
  horse:    { ear: 'up',   tail: 'hair',  ears: 'M120 116 L128 82 L144 108 Z M180 116 L172 82 L156 108 Z' },
  beaver:   { ear: 'tiny', tail: 'paddle',ears: 'M110 132 a18 18 0 1 1 32 -10 Z M190 132 a18 18 0 1 0 -32 -10 Z' },
  sloth:    { ear: 'tiny', tail: 'none',  ears: 'M112 136 a16 16 0 1 1 28 -10 Z M188 136 a16 16 0 1 0 -28 -10 Z' }
};

/* 動物のシルエットSVG（300x300・顔と座り姿勢のみの簡易形） */
function animalSilhouette(kind, fill) {
  const a = ANIMAL_ART[kind] || ANIMAL_ART.cat;
  const tail = {
    long: '<path d="M218 214 Q262 208 258 168 Q256 150 244 150 Q256 172 232 190 Q220 198 214 200 Z"/>',
    puff: '<circle cx="244" cy="208" r="22"/>',
    stub: '<ellipse cx="240" cy="218" rx="18" ry="12"/>',
    up:   '<path d="M228 216 Q252 200 246 168 L256 166 Q264 206 234 226 Z"/>',
    fluff:'<path d="M220 212 Q268 206 262 158 Q258 138 240 146 Q258 168 240 190 Q228 198 216 202 Z"/>',
    big:  '<path d="M218 212 Q286 210 280 140 Q276 108 252 112 Q276 140 264 176 Q252 200 214 202 Z"/>',
    ring: '<path d="M218 210 Q266 204 260 156 Q256 134 240 140 Q258 166 240 188 Q228 196 214 200 Z"/>',
    feather:'<path d="M212 214 Q258 210 254 172 L262 166 Q262 212 216 222 Z"/>',
    thin: '<path d="M220 216 Q266 212 262 160 Q262 150 256 148 Q262 176 234 196 Q222 202 214 204 Z"/>',
    none: '',
    hair: '<path d="M220 214 Q270 218 276 260 L262 262 Q254 232 216 224 Z"/>',
    paddle:'<ellipse cx="252" cy="216" rx="24" ry="14" transform="rotate(-18 252 216)"/>'
  }[a.tail] || '';
  const headEars = a.ears || '';
  return `<g fill="${fill}">
    ${tail}
    <ellipse cx="150" cy="216" rx="74" ry="62"/>
    <ellipse cx="150" cy="150" rx="58" ry="52"/>
    ${headEars}
    <ellipse cx="150" cy="252" rx="60" ry="26"/>
  </g>`;
}

/* カード表面（実画像があればファイル、なければ仮画像SVG） */
function CARD_FRONT_ART(card) {
  if (card.img) return card.img;
  const g = GENRES[card.genre];
  const isSR = card.rarity === 'SR';
  const grad = isSR ? 'gold' : 'plain';
  const bg = `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${g.colorSoft}"/><stop offset="1" stop-color="${g.color}"/>
    </linearGradient>
    ${grad === 'gold' ? `<linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#E8C878"/><stop offset="0.5" stop-color="#C9A050"/><stop offset="1" stop-color="#EAD8A0"/>
    </linearGradient>` : `<linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#D9C9A8"/><stop offset="1" stop-color="#B9A47E"/>
    </linearGradient>`}
  </defs>
  <rect width="315" height="440" rx="22" fill="#FBF6EC"/>
  <rect x="8" y="8" width="299" height="424" rx="18" fill="url(#bg)"/>
  <rect x="8" y="8" width="299" height="424" rx="18" fill="none" stroke="url(#frame)" stroke-width="${isSR ? 6 : 3}"/>`;
  const rarityCol = { N: '#8C7A64', R: '#4A6FA5', SR: '#A8842C' }[card.rarity];
  const badge = `<g><rect x="248" y="22" width="46" height="30" rx="8" fill="${rarityCol}"/>
    <text x="271" y="43" font-size="18" font-weight="bold" fill="#FFF" text-anchor="middle" font-family="sans-serif">${card.rarity}</text></g>`;
  const genreTag = `<rect x="22" y="24" width="120" height="26" rx="13" fill="rgba(255,255,255,0.75)"/>
    <text x="82" y="42" font-size="13" font-weight="bold" fill="#4A3826" text-anchor="middle" font-family="sans-serif">${g.name}</text>`;
  const silhouette = `<g transform="translate(58,60) scale(0.66)" opacity="0.9">${animalSilhouette(card.animal, 'rgba(255,255,255,0.85)')}</g>
  <g transform="translate(40,50) scale(0.7)" opacity="0.35">${animalSilhouette(card.animal, 'rgba(107,90,70,0.5)')}</g>`;
  const namePlate = `<rect x="30" y="352" width="255" height="52" rx="26" fill="rgba(255,253,248,0.92)" stroke="url(#frame)" stroke-width="2"/>
    <text x="157" y="386" font-size="19" fill="#43331F" text-anchor="middle" font-family="'Hiragino Maru Gothic ProN','Hiragino Sans',sans-serif" font-weight="bold">${card.name}｜${card.act}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="315" height="440" viewBox="0 0 315 440">${bg}${genreTag}${badge}${silhouette}${namePlate}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* カード裏面（実画像があればデザインの裏面画像をそのまま使用） */
function CARD_BACK_ART(card) {
  if (card.imgBack) return card.imgBack;
  const g = GENRES[card.genre];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="315" height="440" viewBox="0 0 315 440">
    <rect width="315" height="440" rx="22" fill="#FBF6EC"/>
    <rect x="8" y="8" width="299" height="424" rx="18" fill="${g.colorSoft}" opacity="0.5"/>
    <g transform="translate(8,40) scale(1.0)" opacity="0.18">${animalSilhouette(card.animal, g.color)}</g>
  </svg>`;
}

const _k3 = 'e5cac8581b42e5f771db4ebe429053bb';

/* 未獲得カードのシルエットアート（実画像・名前を参照しない） */
function CARD_SILHOUETTE_ART(card) {
  const g = GENRES[card.genre];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="315" height="440" viewBox="0 0 315 440">
    <rect width="315" height="440" rx="22" fill="#E8E2D4"/>
    <rect x="8" y="8" width="299" height="424" rx="18" fill="#D8D0BE"/>
    <g transform="translate(60,110) scale(1.55)" opacity="0.45">${animalSilhouette(card.animal, '#B9AF97')}</g>
    <text x="157" y="400" text-anchor="middle" font-family="sans-serif" font-size="26" fill="#8F8672">???</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
