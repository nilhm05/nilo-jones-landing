/* El coche reacciona a lo que se marca. Independiente de app.js: solo mira qué panel está abierto
   y qué casillas están marcadas. Si este archivo falta o falla, la web funciona igual. */
(function () {
  const svg = document.querySelector('svg.coche');
  if (!svg) return;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const movil = matchMedia('(max-width: 599px)');
  // Para las cartas y la imagen de compartir: <html data-captura> deja el coche entero y ya acabado.
  const captura = 'captura' in document.documentElement.dataset;
  let volviendo = false, tocado = false; // al cambiar de idioma, el dibujo aparece como estaba
  const directo = () => captura || volviendo || quieto.matches;

  const visor = svg.parentElement;
  // El plano se pide al acercarse al coche, no al abrir la página. Si no llega, el coche sigue siendo la foto y todo lo demás funciona.
  let pedido = null;
  // Sin «:has» (navegadores viejos) el plano no se vería: tampoco se pide.
  const cargar = () => pedido ||= (CSS.supports('selector(:has(a))') ? fetch(svg.dataset.plano) : Promise.reject(new Error('antiguo'))).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((t) => {
    const [trazos, dibujo] = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement.children;
    if (!dibujo?.matches('.plano')) throw new Error('plano'); // ha llegado otra cosa en su sitio
    const dentro = $('.por-dentro', svg), estudio = $('image', dentro);
    estudio.setAttribute('href', estudio.dataset.href);
    dentro.append(document.importNode(trazos, true));
    svg.insertBefore(document.importNode(dibujo, true), $('.sombras', svg));
    svg.classList.add('con-plano');
    volviendo = !tocado;
    if (volviendo) { const c = $$(`[data-de="${abierto()}"]`).filter((x) => x.checked).at(-1); enfoque = c ? `${c.dataset.de}-${c.value}` : null; } // al venir del otro idioma, mirando a lo mismo
    sincronizar(); camara(abierto()); volviendo = false;
  }).catch(() => {}).then(() => { svg.dataset.listo = ''; });
  if (!svg.animate) return;

  const crear = (tipo, attrs, padre) => {
    const e = document.createElementNS(NS, tipo);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (padre) padre.appendChild(e);
    return e;
  };

  /* 1. Cámara. Al elegir una zona, el coche pasa a plano y la cámara se acerca a ella. */
  const entero = () => (movil.matches ? [120, 136, 1116, 526] : [98, 92, 1160, 652]); // en el móvil no hay rótulos: el coche, más grande
  let TODO = entero();
  // x, y, ancho, en medidas del plano. El alto sale de la proporción, para que la página no salte.
  const PLANOS = {
    frenos: [172, 372, 460], motor: [150, 304, 480], luces: [50, 272, 500], ruedas: [130, 160, 1090],
    escape: [280, 222, 1040], aire: [76, 296, 565], carroceria: null, // la carrocería es el coche entero
  };
  const ENFOQUES = { // síntomas que se ven mejor desde otro sitio
    'frenos-0': [132, 366, 500], 'frenos-1': [345, 345, 305], 'motor-3': [110, 306, 640], 'luces-0': [325, 326, 230], 'luces-1': [345, 326, 230], 'luces-2': [-12, 322, 310],
    'ruedas-0': [185, 268, 690], 'ruedas-1': [170, 377, 480], 'ruedas-2': [170, 377, 480], 'escape-0': [800, 372, 480], 'escape-1': [1060, 382, 340], 'escape-2': [740, 366, 440],
    'aire-0': [400, 322, 340], 'aire-1': [400, 322, 340], 'aire-2': [400, 322, 340], 'carroceria-0': [430, 330, 400], 'carroceria-1': [520, 182, 740],
  };
  const PLANO = { e: .9, x: 75, y: 60 }; // cómo va puesto plano.svg sobre la foto
  let enfoque = null; // el último síntoma marcado
  // En pantallas anchas, el mismo encuadre algo más abierto: alrededor van los rótulos.
  const abrir = ([x, y, w]) => {
    const W = w * (movil.matches ? 1 : 1.2), H = W * TODO[3] / TODO[2], h = w * 526 / 1116;
    return [(x - (W - w) / 2) * PLANO.e + PLANO.x, (y - (H - h) / 2) * PLANO.e + PLANO.y, W * PLANO.e];
  };
  const rotulos = $$('.rotulo, .sobre, .sombras', svg);
  let plano = TODO.slice(), viaje = 0;
  const boton = document.createElement('button');
  boton.type = 'button'; boton.className = 'ver-todo'; boton.hidden = true; boton.tabIndex = -1;
  boton.setAttribute('aria-hidden', 'true'); // solo cambia el dibujo: a un lector de pantalla no le dice nada
  boton.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5M7.5 10.5H13.5"/></svg>';
  if (!captura) visor.append(boton);

  function camara(zona) {
    const de = (enfoque?.startsWith(`${zona}-`) && ENFOQUES[enfoque]) || PLANOS[zona], p = de && svg.classList.contains('con-plano') && abrir(de);
    const destino = p ? [...p, p[2] * TODO[3] / TODO[2]] : TODO;
    visor.classList.toggle('cerca', Boolean(p));
    boton.hidden = !p;
    // De lejos las líneas engordan y de cerca adelgazan: siempre se ven finas, pero se ven.
    svg.style.setProperty('--g', Math.max(.55, Math.min(2.6, ((movil.matches ? 1 : 1.25) * destino[2] / PLANO.e / (svg.clientWidth || 360)) ** .6)).toFixed(2));
    const mio = ++viaje, desde = plano.slice(), t0 = performance.now();
    const ver = (v) => { plano = v; svg.setAttribute('viewBox', v.map((n) => Number(n.toFixed(2))).join(' ')); if (!movil.matches) { const k = v[2] / TODO[2]; rotulos.forEach((t) => t.setAttribute('transform', `translate(${(v[0] - TODO[0] * k).toFixed(2)} ${(v[1] - TODO[1] * k).toFixed(2)}) scale(${k.toFixed(4)})`)); } }; // los rótulos no se mueven con la cámara
    if (directo() || destino.every((v, i) => v === desde[i])) { ver(destino.slice()); return; }
    // Si las dos zonas están lejos, la cámara se aparta a mitad de camino: un barrido de cerca marea.
    const centro = (v) => v[0] + v[2] / 2, base = (v) => v[1] + v[3];
    const lejos = Math.abs(centro(destino) - centro(desde));
    const alza = Math.max(0, Math.min(TODO[2], lejos * 2.6) - Math.max(desde[2], destino[2]));
    const ms = 720 + Math.min(520, 420 * lejos / Math.min(desde[2], destino[2]));
    (function paso(t) {
      if (mio !== viaje) return;
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      if (k === 1) { ver(destino.slice()); return; }
      const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      const m = alza ? k * k * (3 - 2 * k) : e;
      const ancho = desde[2] + (destino[2] - desde[2]) * e + alza * Math.sin(Math.PI * k) ** 2;
      const alto = ancho * TODO[3] / TODO[2];
      const x = centro(desde) + (centro(destino) - centro(desde)) * m, y = base(desde) + (base(destino) - base(desde)) * m;
      ver([x - ancho / 2, y - alto, ancho, alto]);
      requestAnimationFrame(paso);
    })(t0);
  }

  /* 2. Entrada: una franja recorre el coche y deja ver un momento lo que hay debajo de la chapa. */
  let acabarEntrada = () => {};
  function entrada() {
    svg.classList.add('visto');
    const foto = $('.por-dentro', svg), ancho = 250;
    const clip = crear('clipPath', { id: 'pasada' }, svg);
    const hueco = crear('rect', { x: 0, y: 0, width: ancho, height: 756 }, clip);
    const luz = crear('g', { class: 'pasada', 'aria-hidden': 'true' });
    crear('path', { d: `M0 0V756M${ancho} 0V756` }, luz);
    svg.insertBefore(luz, $('.sombras', svg));
        foto.setAttribute('clip-path', 'url(#pasada)'); foto.style.display = 'inline';
    let viva = true;
    acabarEntrada = () => { viva = false; foto.removeAttribute('clip-path'); foto.removeAttribute('style'); clip.remove(); luz.remove(); acabarEntrada = () => {}; };
    const t0 = performance.now() + 200, desde = TODO[0] - ancho, tramo = TODO[2] + ancho;
    (function paso(t) {
      if (!viva) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 2000)), x = desde + tramo * (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      hueco.setAttribute('x', x); luz.setAttribute('transform', `translate(${x})`);
      if (k < 1) requestAnimationFrame(paso); else acabarEntrada();
    })(performance.now());
  }

  /* 3. Cada síntoma se ve. Dura menos de 2 s, no se repite y deja una huella quieta mientras siga marcado. */
  const suave = 'cubic-bezier(.3,.7,.2,1)';
  // Gira o escala alrededor de un punto del dibujo, sin depender de cómo entiende cada navegador el origen.
  const en = (x, y, t) => `translate(${x}px, ${y}px) ${t} translate(${-x}px, ${-y}px)`;
  // Al acabar, el final queda como estilo fijo: con la animación viva, el dibujo se ve algo borroso.
  function animar(el, pasos, ms, extra, alAcabar) {
    const { offset, easing, ...fin } = pasos.at(-1);
    const acabar = alAcabar || (() => Object.assign(el.style, fin));
    if (directo()) { acabar(); return null; }
    const a = el.animate(pasos, { duration: ms, easing: suave, fill: 'both', ...extra });
    a.onfinish = () => { acabar(); a.cancel(); };
    return a;
  }
  const linea = (d, g, c) => crear('path', { d, class: c || '' }, g);
  const parpadeo = (el, op, ms, extra) => animar(el, op.map((o) => ({ opacity: o })), ms, { easing: 'linear', ...extra });
  function trazar(p, ms, delay) { // la línea se dibuja sola; al acabar queda entera
    if (directo()) return;
    p.setAttribute('pathLength', 1); p.style.strokeDasharray = 1;
    animar(p, [{ strokeDashoffset: 1, opacity: 0 }, { opacity: 1, offset: .05 }, { strokeDashoffset: 0, opacity: 1 }], ms, { delay: delay || 0 }, () => { p.removeAttribute('pathLength'); p.removeAttribute('style'); });
  }
  const punto = (x, y, r, a) => `${(x + r * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(y + r * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
  const ruido = (g, x, y, radios, a, b) => radios.forEach((r, i) => { // ondas que salen de la pieza
    parpadeo(linea(`M${punto(x, y, r, a)}A${r} ${r} 0 0 1 ${punto(x, y, r, b)}`, g), [0, 1, .15, 1, .15, 1 - i * .2], 1200, { delay: i * 110 });
  });
  const olor = (g, xs, y, s) => xs.forEach((x, i) => trazar(linea(`M${x} ${y}c${-9 * s} ${-9 * s} ${9 * s} ${-18 * s} 0 ${-27 * s}s${9 * s} ${-18 * s} 0 ${-27 * s}`, g), 900, i * 160));
  const copo = (x, y, r) => [0, 60, 120, 180, 240, 300].map((a) => `M${x} ${y}L${punto(x, y, r, a + 30)}M${punto(x, y, r * .98, a + 8)}L${punto(x, y, r * .6, a + 30)}L${punto(x, y, r * .98, a + 52)}`).join('');
  // Mover una parte del plano. Al desmarcar, todo vuelve a su sitio.
  let movidas = [];
  const parte = (z, s) => $(`.elegida[data-de-pieza="${z}"]${s ? ` ${s}` : ''}`, svg);
  function mover(el, pasos, ms, extra) { if (el) movidas.push({ el, a: animar(el, pasos, ms, extra), queda: true }); }
  function temblar(el, px) { // va a menos, acaba en su sitio y no deja rastro
    if (directo() || !el) return;
    const a = el.animate(Array.from({ length: 19 }, (_, i) => {
      const q = px * (1 - i / 18);
      return { transform: `translate(${(i % 2 ? q : -q).toFixed(2)}px, ${((i % 4 < 2 ? q : -q) / 2).toFixed(2)}px)` };
    }), { duration: 1200, easing: 'linear' });
    movidas.push({ el, a });
  }
  // Un trozo de una pieza del plano, para moverlo por su cuenta.
  function calca(g, href, id, d) { // href: el nombre de la pieza, o dónde están sus trazos
    const q = crear('g', {}, g);
    crear('path', { d, 'clip-rule': 'evenodd' }, crear('clipPath', { id: `solo-${id}` }, q));
    const u = crear('g', { 'clip-path': `url(#solo-${id})` }, q);
    if (href[0] === '#') crear('use', { href }, u); else u.append(...[...$(href, svg).children].map((x) => x.cloneNode(true)));
    return q;
  }
  const FARO = 'M93 399C98 395.3 102.3 390.4 108 388C114.9 385.1 122.6 384.3 130 383.5C146.6 381.7 163.3 381.2 180 380C194.3 379 208.7 378 223 377C219.3 379.7 215.8 382.6 212 385C206.8 388.3 201.6 391.6 196 394C190.2 396.5 184.2 398.3 178 399.5C165.4 401.9 152.7 403.1 140 404.5C129.7 405.6 119.4 407.1 109 407C105.2 407 101.4 405.7 98 404C95.9 402.9 94.7 400.7 93 399Z';
  const PUERTA = 'M761 214C757.3 232.7 753.2 251.3 750 270C747.2 285.9 745.4 302 743 318C740.8 332.7 737.6 347.2 736 362C733.9 381.3 732.9 400.6 732 420C731.2 436.7 730.6 453.3 731 470C731.3 482.5 733 495 734 507.5L938 506L939 492C940.3 482 940.9 471.9 943 462C944.6 454.5 947.5 447.3 950 440C952.5 432.9 955.3 426 958 419C967 404.3 976.8 390.1 985 375C990.2 365.4 994.8 355.4 998 345C999.6 339.9 1000 334.3 999 329C997.9 323 994.9 317.4 992 312C986.9 302.4 980.5 293.4 975 284C966.2 268.8 957.7 253.3 949 238C932.7 233.3 916.7 227.3 900 224C880.2 220.1 860.1 217.9 840 216.5C813.7 214.6 787.3 214.8 761 214Z';
  // La correa del motor corre a tirones. tramos = [[cuánto avanza, en cuánto tiempo], ...]
  function correa(g, tramos) {
    const p = linea('M222.500 453A12 12 0 0 1 246 455.500L226.500 489.500A13.500 13.500 0 0 1 200 485L198.500 456.500A8.300 8.300 0 0 1 212 449.500Z', g, 'correa');
    const ms = tramos.reduce((s, x) => s + x[1], 0);
    let avance = 0, t = 0;
    animar(p, [{ strokeDashoffset: 0 }, ...tramos.map(([d, m]) => { avance -= d; t += m; return { strokeDashoffset: avance, offset: Math.min(1, t / ms) }; })], ms, { easing: 'linear' });
  }

  // Recuadro con lo que de lado no se puede ver.
  function recuadro(g, x, y, ancho, alto) {
    const q = crear('g', {}, g);
    crear('rect', { x, y, width: ancho, height: alto, rx: 10, class: 'tapa' }, q);
    parpadeo(q, [0, 1], 260);
    return q;
  }

  const EFECTOS = { // en medidas del plano
    frenos: [
      (g) => { // chirrían: ondas a la salida de cada rueda
        ruido(g, 307, 489, [104, 117, 130], 160, 200);
        ruido(g, 1040, 492, [104, 117, 130], -20, 20);
      },
      (g) => { // el pedal se va al suelo; flojo, dónde debería estar
        linea('M455 476H590', g);
        const brazo = 'M501 385H560V480H492V408H501Z'; // el soporte no se mueve: solo lo que se pisa
        calca(g, '#p-pedal', 'soporte', `M440 330H570V480H440Z${brazo}`);
        calca(g, '#p-pedal', 'brazo', brazo).style.opacity = .32;
        animar(calca(g, '#p-pedal', 'brazo-pisado', brazo), [0, 21, 14, 21].map((a) => ({ transform: en(497, 382, `rotate(${a}deg)`) })), 1100);
        
      },
      (g) => { // discos alabeados: se quedan dibujados dos veces
        temblar(parte('frenos', '.d1'), 4); temblar(parte('frenos', '.d2'), 4);
        [[307, 489], [1040, 492]].forEach(([cx, cy]) => [-9, 9].forEach((d) => parpadeo(crear('circle', { cx: cx + d, cy, r: 63 }, g), [0, 0, .9], 1200)));
      },
    ],
    motor: [
      (g) => { // el testigo del motor
        const q = recuadro(g, 412, 396, 112, 84), t = crear('g', { transform: 'translate(466 441) scale(1.95)' }, q);
        linea('M-10 -4L-5 -9H8L13 -4H17V-8H22V9H17V5H13L8 10H-6L-10 6Z', t, 'lleno');
        linea('M-10 1H-17M-17 -6V8M1 -9V-14M-6 -14H8', t);
        parpadeo(t, [0, 1, .1, 1, .1, 1], 1300);
      },
      (g) => { // pierde fuerza: la correa se va parando y la aguja cae
        correa(g, [[240, 600], [90, 600], [24, 650]]);
        const q = crear('g', { transform: 'translate(412 392) scale(1.15)' }, recuadro(g, 412, 392, 120, 86));
        linea('M18 56A34 34 0 1 1 86 56M52 22v7M25 39l6 4M79 39l-6 4', q);
        const aguja = linea('M52 56L75 36', q);
        crear('circle', { cx: 52, cy: 56, r: 4, class: 'lleno' }, q);
        animar(aguja, [0, -30, -20, -75, -66, -118].map((a) => ({ transform: en(52, 56, `rotate(${a}deg)`) })), 1700);
      },
      (g) => { ruido(g, 285, 415, [110, 126, 142], -24, 24); temblar(parte('motor'), 3); correa(g, [[60, 300], [10, 150], [70, 300], [6, 200], [80, 400]]); },
      (g) => { // gota y charco de aceite
        const forma = 'M265 518c-6 9-8 12-8 15.500a8 8 0 0 0 16 0c0-3.500-2-6.500-8-15.500Z';
        animar(crear('ellipse', { cx: 265, cy: 583, rx: 46, ry: 6.5, class: 'lleno' }, g), [{ transform: en(265, 583, 'scale(0)') }, { transform: en(265, 583, 'scale(1)') }], 700, { delay: 800 });
        animar(linea(forma, g, 'lleno'), [{ transform: 'translateY(-10px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: .35, easing: 'cubic-bezier(.6,0,1,1)' }, { transform: 'translateY(42px)', opacity: 1, offset: .9 }, { transform: 'translateY(46px)', opacity: 0 }], 1000);
        animar(linea(forma, g, 'lleno'), [{ transform: 'translateY(-10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 500, { delay: 1200 });
      },
    ],
    luces: [
      (g) => { // no arranca: dos intentos y la batería se queda en las últimas
        crear('rect', { x: 375, y: 369.5, width: 61, height: 25, rx: 2.5, class: 'tapa' }, g);
        const carga = crear('rect', { x: 377.5, y: 372, width: 56, height: 20, rx: 1, class: 'lleno' }, g);
        animar(carga, [1, 1, .55, .6, .3, .34, .15].map((n) => ({ transform: en(377.5, 0, `scaleX(${n})`) })), 1300, { easing: 'linear' });
      },
      (g) => { // en frío: un copo que se posa junto a la batería
        const c = linea(copo(500, 383, 20), g);
        animar(c, [{ opacity: 0, transform: en(500, 383, 'rotate(-60deg) scale(.5)') }, { opacity: 1, transform: en(500, 383, 'rotate(0deg) scale(1)') }], 700);
      },
      (g) => { // el faro falla y se apaga: queda en puntos la luz que falta. El piloto de atrás sí va.
        const luz = linea('M96 392L6 358V432L98 404Z', g, 'haz');
        parpadeo(luz, [0, 1, 1, .1, .9, .05, .6, 0], 1300);
        parpadeo(crear('path', { d: FARO, class: 'apagado' }, g), [0, 0, 0, .9, .1, .95, .3, 1], 1300);
        parpadeo(linea('M82 387L18 364M80 397H10M84 407L20 428', g, 'antes'), [0, 1], 250, { delay: 1200 });
        parpadeo(linea('M1254 332L1276 326M1256 342H1280M1254 352L1276 358', g), [0, 1], 300);
      },
    ],
    ruedas: [
      (g) => { // se va hacia un lado: la rueda gira y, visto desde arriba, el coche se sale de la línea
        mover(parte('ruedas', '.r1'), [{ transform: en(307, 489, 'scaleX(1)') }, { transform: en(307, 489, 'scaleX(.8)') }], 800);
        const q = crear('g', { transform: 'translate(706 482) rotate(-90) scale(1.25) translate(-612 -254)' }, recuadro(g, 612, 424, 172, 118));
        linea('M612 312V196', q, 'antes');
        const c = crear('g', {}, q);
        linea('M600 268q0-10 12-10t12 10v34q0 8-12 8t-12-8Z', c, 'tapa');
        linea('M603 276q9-5 18 0M604 300q8 3 16 0', c);
        animar(c, [{ transform: en(612, 300, 'rotate(0deg)') }, { transform: `translate(-6px, -8px) ${en(612, 300, 'rotate(-24deg)')}` }], 1100, { delay: 200 });
        trazar(linea('M592 244C588 230 582 220 574 210M573 223L574 210L586 215', q), 500, 800);
      },
      (g) => { // vibra al rodar: la goma se queda dibujada dos veces
        temblar(parte('ruedas', '.r1'), 5); temblar(parte('ruedas', '.r2'), 5);
        [[307, 489], [1040, 492]].forEach(([cx, cy]) => [-10, 10].forEach((d) => parpadeo(crear('circle', { cx: cx + d, cy, r: 93 }, g), [0, 0, .8], 1200)));
      },
      (g) => { // gastados: el corte de la goma. En puntos, el dibujo de una nueva; lleno, lo que queda.
        const q = crear('g', { transform: 'translate(440 432) scale(1.27)' }, recuadro(g, 440, 432, 150, 108));
        linea('M14 68V20H28V46H40V20H54V46H66V20H80V46H92V20H104V68', q, 'antes');
        const goma = linea('M14 70V42H28V46H40V42H54V46H66V42H80V46H92V42H104V70Z', q, 'lleno');
        animar(goma, [{ transform: 'translateY(-22px)', opacity: 0 }, { transform: 'translateY(-22px)', opacity: 1, offset: .2 }, { transform: 'none', opacity: 1 }], 1300);
      },
    ],
    escape: [
      (g) => { ruido(g, 1162, 480, [48, 62, 76], 58, 122); temblar(parte('escape'), 3); },
      (g) => [[1286, 494, 11], [1306, 474, 16], [1296, 440, 21]].forEach(([x, y, r], i) => animar(crear('circle', { cx: x, cy: y, r, class: 'humo' }, g), [{ opacity: 0, transform: `translate(${1264 - x}px, ${498 - y}px) ${en(x, y, 'scale(.2)')}` }, { opacity: 1 - i * .15, transform: `translate(0px, 0px) ${en(x, y, 'scale(1)')}` }], 1000, { delay: i * 220 })),
      (g) => olor(g, [880, 908, 936], 456, 1),
    ],
    aire: [
      (g) => { // sale aire, pero no frío: el copo se tacha
        [[572, 376, 44], [576, 390, 52], [572, 404, 44]].forEach(([x, y, l], i) => animar(linea(`M${x} ${y}h${l}`, g), [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], 600, { delay: i * 120 }));
        parpadeo(linea(copo(664, 390, 18), g), [0, 1, 1, .6], 1100, { delay: 250 });
        trazar(linea('M645 412L683 368', g), 300, 1250);
      },
      (g) => olor(g, [586, 612, 638], 422, 1.05),
      (g) => { // no sale nada: el aire no llega
        [[376, 60], [390, 70], [404, 60]].forEach(([y, l], i) => {
          animar(linea(`M574 ${y}h${l}`, g), [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none', offset: .35 }, { opacity: 0, transform: 'none' }], 900, { delay: i * 70 });
          parpadeo(linea(`M606 ${y}h${l - 14}`, g, 'antes'), [0, 1], 300, { delay: 900 });
        });
        trazar(linea('M574 378L598 402', g), 180, 1000); trazar(linea('M598 378L574 402', g), 180, 1160);
      },
    ],
    carroceria: [
      (g) => { // el golpe, y los arañazos que salen de él
        const q = crear('g', { transform: 'translate(-112 146)' }, g);
        const golpe = linea('M706 244L712 257L726 251L722 265L736 271L722 277L727 291L713 285L706 299L700 285L686 291L691 277L677 271L691 265L687 251L700 257Z', q, 'tapa');
        animar(golpe, [{ opacity: 0, transform: en(706, 271, 'scale(.2)') }, { opacity: 1, transform: en(706, 271, 'scale(1.25)'), offset: .6 }, { opacity: 1, transform: en(706, 271, 'scale(1)') }], 450);
        ['M744 262C776 258 804 250 832 238', 'M748 273C784 270 812 263 846 249', 'M744 284C770 283 792 278 814 270'].forEach((d, i) => trazar(linea(d, q), 380, 420 + i * 130));
        temblar(parte('carroceria'), 2.5);
      },
      (g) => { // la puerta de atrás no llega a encajar
        crear('path', { d: PUERTA, class: 'abierto' }, g);
        const p = crear('g', {}, g);
        linea(PUERTA, p, 'tapa'); calca(p, '.elegida[data-de-pieza="carroceria"]', 'puerta', PUERTA).style.setProperty('--masa', 'none');
        animar(p, [0, 1, .45, .8, .6, .7].map((n) => ({ transform: en(742, 360, `skewY(${n * 4}deg) scaleX(${1 - n * .2})`) })), 1500, { easing: 'ease-in-out' });
      },
    ],
  };

  const puestos = new Map(); // «frenos-0» → su dibujo y lo que mueve
  const casilla = (id) => $(`[data-de="${id.split('-')[0]}"][value="${id.split('-')[1]}"]`);
  function sincronizar() {
    if (!svg.classList.contains('con-plano')) return; // en cuanto llegue el plano, se vuelve a llamar
    for (const [id, p] of puestos) {
      if (casilla(id)?.checked) continue;
      p.capa.remove(); puestos.delete(id); svg.classList.remove(`con-${id}`);
      p.movidas.forEach(({ el, a, queda }) => { if (a) { a.onfinish = null; a.cancel(); } if (queda) { el.style.cssText = ''; el.getAttribute('style'); el.removeAttribute('style'); } });
    }
    $$('[data-de]').filter((c) => c.checked).forEach((c) => {
      const id = `${c.dataset.de}-${c.value}`, f = EFECTOS[c.dataset.de]?.[Number(c.value)];
      if (!f || puestos.has(id)) return;
      const capa = crear('g', { class: 'efecto', 'data-de-zona': c.dataset.de, transform: `translate(${PLANO.x} ${PLANO.y}) scale(${PLANO.e})`, 'aria-hidden': 'true' });
      const conRecuadro = [...puestos.values()].find((p) => $('.tapa', p.capa)); // un recuadro nunca queda tachado
      svg.insertBefore(capa, conRecuadro ? conRecuadro.capa : $('.sombras', svg));
      movidas = []; svg.classList.add(`con-${id}`); f(capa); puestos.set(id, { capa, movidas });
    });
    puestos.forEach((p) => p.capa.classList.toggle('actual', p.capa.dataset.deZona === abierto()));
  }
  document.addEventListener('change', (e) => { if (!e.target.dataset.de) return; tocado = true; cargar(); acabarEntrada(); sincronizar(); enfoque = e.target.checked ? `${e.target.dataset.de}-${e.target.value}` : null; camara(abierto()); });
  $('#borrar')?.addEventListener('click', () => setTimeout(sincronizar));

  /* La cámara sigue al panel abierto, se elija con dedo, ratón o teclado. */
  const abierto = () => $$('.panel').find((p) => !p.hidden)?.id.replace('panel-', '') || null;
  let ultima = null;
  let ojo = null; // espera a que el coche se vea para hacer la entrada
  const seguir = () => { const z = abierto(); if (z !== ultima) { ultima = z; if (!enfoque?.startsWith(`${z}-`)) enfoque = null; if (z && ojo) { ojo.disconnect(); ojo = null; svg.classList.add('visto'); } if (z) cargar(); acabarEntrada(); sincronizar(); camara(z); } };
  $$('.panel').forEach((p) => new MutationObserver(seguir).observe(p, { attributes: true, attributeFilter: ['hidden'] }));
  boton.addEventListener('click', () => camara(null));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !boton.hidden && !$('dialog[open]')) camara(null); });
  // Tras la lupa, tocar otra vez una zona con algo marcado vuelve a acercarla. Sin nada marcado, la quita.
  document.addEventListener('click', (e) => { if (boton.hidden && e.target.closest('[data-zona], [data-servicio]')) camara(abierto()); });
  movil.addEventListener?.('change', () => { TODO = entero(); rotulos.forEach((t) => t.removeAttribute('transform')); camara(abierto()); });

  // Al volver del otro idioma, el dibujo sigue como estaba y sin repetir la entrada.
  const delOtroIdioma = $$('.idiomas a').some((a) => a.href.split('#')[0] === document.referrer);
  volviendo = true; camara(null); sincronizar(); seguir(); volviendo = false;
  if (captura || !window.IntersectionObserver) cargar();
  else { const cerca = new IntersectionObserver((v) => { if (v.at(-1).isIntersecting) { cerca.disconnect(); cargar(); } }, { rootMargin: '700px' }); cerca.observe(svg); }
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-zona], [data-servicio]')) { tocado = true; cargar(); } }, { passive: true });
  // La pasada espera a que el coche se vea y a que haya llegado el plano.
  const sinTocar = () => !delOtroIdioma && !directo() && !ultima && !puestos.size;
  if (sinTocar() && window.IntersectionObserver) {
    ojo = new IntersectionObserver((v) => {
      if (!v.at(-1).isIntersecting) return;
      ojo.disconnect(); ojo = null;
      cargar().then(() => { if (sinTocar() && svg.classList.contains('con-plano')) entrada(); else svg.classList.add('visto'); });
    }, { threshold: .55 });
    ojo.observe(svg);
  } else svg.classList.add('visto');
})();
