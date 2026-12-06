'use strict';

(() => {
  const bench = document.querySelector('[data-bench]');
  const canvas = bench.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const power = bench.querySelector('.power-button');
  const ink = '#29392f';
  const metal = '#d7d9bf';
  const orange = '#c45c32';
  let on = true;

  function path(shape, fill, stroke = ink, width = 1.8) {
    const p = new Path2D(shape);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(p);
    }
  }

  function oval(x, y, rx, ry, fill, stroke = ink, width = 1.8) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function pivot(x, y, radius) {
    oval(x, y, radius, radius, '#758271');
    oval(x, y, radius * .66, radius * .66, metal, ink, 1.1);
    path('M' + (x - radius / 3) + ' ' + (y + 2) + 'l' + (radius * .66) + ' -4', null, ink, 1.4);
  }

  function spring(x, y, endX, endY) {
    const length = Math.hypot(endX - x, endY - y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(endY - y, endX - x));
    path('M0 0H' + length, null, ink, 1.5);
    ctx.strokeStyle = '#46594a';
    ctx.lineWidth = 1.45;
    for (let i = 4; i < length - 4; i += 3.5) {
      ctx.beginPath();
      ctx.ellipse(i, 0, 1.8, 4.3, -.3, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBaseAndArms() {
    // Twin stays, return springs and slotted pivot screws.
    path('M226 247 L161 137 Q157 130 164 127 L171 127 L237 243 Z', '#7f8e7b');
    path('M237 246 L180 138 Q178 134 183 132 L188 131 L250 241 Z', metal);
    path('M168 131 L309 46 L318 50 L178 144 Z', '#a4b19a');
    path('M183 143 L323 61 L326 66 L188 151 Z', metal);
    path('M178 132 L310 54 M191 141 L312 69 M168 140 L222 234', null, '#eef0d8', 1.4);
    path('M200 164L217 173L222 184L205 175Z M249 85L259 80L265 89L256 95Z', '#6d7d6b');
    spring(196, 153, 231, 224);
    spring(196, 136, 254, 101);
    path('M171 124 Q158 116 158 131 Q158 144 170 148 Q181 155 189 146 L181 137Z', '#a4ab93');
    pivot(170, 135, 10.5);
    pivot(186, 143, 5.5);
    path('M305 44 Q313 37 320 44 L337 58 L331 70 L310 58Z', '#89937d');
    pivot(314, 51, 7.5);

    // A pressed-metal foot with a stepped rim and the rotary bracket above it.
    path('M163 266 C164 256 197 247 233 247 C265 247 301 253 303 263 L303 272 C299 285 173 288 161 274Z', '#8c4327');
    oval(232, 265, 70, 13.5, orange);
    path('M174 264 Q181 248 220 245 Q256 242 287 256 L294 263 Q292 270 242 273 Q196 274 174 267Z', '#d97948');
    path('M183 261 Q195 251 222 250 M180 267 Q217 278 286 266', null, '#f2b380', 1.4);
    path('M164 273 Q210 289 301 273', null, '#442f25', 1.4);
    oval(235, 250, 16, 4.3, '#a8ab90');
    path('M222 249 L220 235 L226 224 L234 224 L244 235 L246 249 Q238 254 222 249Z', metal);
    pivot(232, 237, 7.5);
  }

  function drawShade() {
    ctx.save();
    ctx.translate(328, 55);
    ctx.rotate(-Math.PI / 6);
    // The shade is drawn in its local frame so the rim and reflector share an axis.
    path('M-8 -10 Q-7 -14 3 -13 L10 -10 L11 6 L-9 6Z', '#63705f');
    path('M-14 3 Q0 -2 14 3 L18 25 Q1 32 -17 25Z', '#bb5e37');
    for (let y = 5; y <= 19; y += 4) path('M-11 ' + y + 'q11 4 23 0', null, '#77412c', 1.1);
    path('M-17 23 Q-19 32 -32 43 Q-51 61 -62 91 Q-62 102 0 104 Q63 102 64 90 Q54 62 33 43 Q20 30 17 23 Q0 28 -17 23Z', orange);
    path('M10 26 Q22 44 34 62 Q41 78 44 97 Q60 96 63 90 Q52 61 33 43 Q22 32 17 24Z', '#a6492c', null);
    path('M-17 31 Q-20 40 -35 54 Q-45 66 -50 79 M-11 34 Q-14 43 -28 60', null, '#efae7d', 2.4);
    path('M-18 25 Q0 33 18 25 M-60 87 Q0 104 62 87', null, '#6f3825', 1.5);
    oval(1, 92, 63, 12, '#dd8960', ink, 2.2);
    oval(1, 93, 58, 8, on ? '#ffe0a1' : '#b1ad92', '#653e2e', 1.45);
    path('M-15 88 Q-14 102 -1 102 Q12 101 15 88 Q0 87 -15 88Z', on ? '#fff5ca' : '#d6d4bd', ink, 1.4);
    path('M-54 94 Q-29 107 27 101', null, on ? '#ffebba' : '#bdb9a0', 1.3);
    ctx.restore();
  }

  function drawRelay() {
    path('M297 269 C331 261 331 292 364 290 S395 269 416 274', null, ink, 4.4);
    path('M297 268 C331 260 331 291 364 289 S395 268 416 273', null, '#858d76', 1.2);
    path('M411 262 L461 256 L486 266 L436 274Z', '#b8c4a6');
    path('M411 262 L436 274 L436 288 L411 277Z', '#889b80');
    path('M436 274 L486 266 L486 280 L436 288Z', '#677d69');
    path('M415 268 L427 273 M415 272 L427 277 M441 278 L451 276 M441 282 L451 280', null, ink, 1.2);
    path('M433 262 L456 259 L469 265 L444 268Z', '#384a3c', ink, 1);
    oval(474, 274, 2, 2, on ? '#ffe5a0' : '#636f5b', ink, .8);
  }

  function draw() {
    if (!ctx) return;
    const scale = canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2) / 600;
    if (!scale) return;
    canvas.width = Math.round(600 * scale);
    canvas.height = Math.round(320 * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Drafting marks and the common work surface.
    path('M20 20h12m-6 -6v12 M568 20h12m-6 -6v12 M20 300h12m-6 -6v12 M568 300h12m-6 -6v12', null, '#8e9c88', 1);
    path('M92 279H511', null, '#99a38e', 1);
    oval(247, 278, 97, 7, '#46603d22', null);
    if (on) {
      const light = ctx.createLinearGradient(333, 126, 431, 276);
      light.addColorStop(0, '#ffc95590');
      light.addColorStop(1, '#f4c25520');
      path('M315 164 L428 108 L546 275 Q447 290 327 277Z', light, null);
      oval(434, 276, 109, 6, '#edc46a55', null);
    }
    drawBaseAndArms();
    drawShade();
    drawRelay();

    const labelSize = Math.max(14, 12 * 600 / canvas.clientWidth);
    ctx.font = labelSize + 'px "DM Sans", sans-serif';
    ctx.fillStyle = '#40533f';
    ctx.textAlign = 'center';
    ctx.fillText('HTTP relay', 492, 223);
    path('M492 231v10l-20 20', null, '#61715d', 1.2);
    oval(471, 261, 2, 2, '#61715d', null);
  }

  function setPower(next) {
    on = next;
    power.setAttribute('aria-checked', String(on));
    power.querySelector('.switch-state').textContent = on ? 'On' : 'Off';
    bench.querySelector('[data-action]').textContent = on ? 'http://relay.local/on' : 'http://relay.local/off';
    bench.querySelector('[data-report]').textContent = '/?accessoryId=desk-lamp&state=' + on;
    draw();
  }

  power.hidden = false;
  power.addEventListener('click', () => setPower(!on));
  new ResizeObserver(draw).observe(canvas.parentElement);
  document.fonts.ready.then(draw);
  draw();
})();
