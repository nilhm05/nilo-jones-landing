// Calcula si el taller está abierto. Sin dependencias: lo usan la web y las pruebas.
(function (raiz) {
  const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

  // Día y hora en España, aunque el móvil esté en otra zona horaria.
  function enMadrid(fecha) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(fecha).map((x) => [x.type, x.value]));
    return { iso: `${p.year}-${p.month}-${p.day}`, minuto: Number(p.hour) * 60 + Number(p.minute) };
  }

  function sumarDias(iso, n) {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  const diaDe = (iso) => DIAS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
  const deVacaciones = (iso, cierres) => (cierres || []).some((c) => iso >= c.desde && iso <= (c.hasta || c.desde));

  function tramos(iso, horario, cierres, festivos) {
    if (deVacaciones(iso, cierres) || (festivos || []).includes(iso)) return [];
    return (horario[diaDe(iso)] || []).map((t) => {
      const [abre, cierra] = t.split('-');
      return { abre, cierra };
    });
  }

  // { abierto: true, cierra } o { abierto: false, abre, dias, dia } (dias: 0 hoy, 1 mañana...)
  // Con festivo o vacaciones: true si hoy abriría y no lo hace por eso.
  // anios: los que tienen festivos cargados. De otro año no se sabe si es festivo: { dudoso: true, tramos } y nada de «abre mañana».
  function estadoHorario(horario, cierres, fecha, festivos, anios) {
    const { iso, minuto } = enMadrid(fecha || new Date());
    const seguro = (f) => !anios || anios.includes(f.slice(0, 4));
    const deHoy = tramos(iso, horario, cierres, festivos);
    if (deHoy.length && !seguro(iso)) return { abierto: deHoy.some((t) => minuto >= minutos(t.abre) && minuto < minutos(t.cierra)), dudoso: true, tramos: deHoy };
    const abriria = (horario[diaDe(iso)] || []).length > 0;
    const motivo = !abriria ? {} : deVacaciones(iso, cierres) ? { vacaciones: true } : (festivos || []).includes(iso) ? { festivo: true } : {};
    for (const t of deHoy) {
      if (minuto >= minutos(t.abre) && minuto < minutos(t.cierra)) return { abierto: true, cierra: t.cierra };
    }
    for (let dias = 0; dias <= 60; dias++) {
      const f = sumarDias(iso, dias);
      const t = tramos(f, horario, cierres, festivos).find((x) => dias > 0 || minutos(x.abre) > minuto);
      if (t && !seguro(f)) break;
      if (t) return { abierto: false, abre: t.abre, dias, dia: diaDe(f), iso: f, ...motivo };
    }
    return { abierto: false, ...motivo };
  }

  raiz.estadoHorario = estadoHorario;
  raiz.diaDeHoy = (fecha) => diaDe(enMadrid(fecha || new Date()).iso);
})(globalThis);
(function () {
  const D = JSON.parse(document.getElementById('datos').textContent);
  const t = D.t;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const pon = (s, v) => s.replace(/\{(\w+)\}(\.?)/g, (_, k, punto) => { const x = String(v[k] ?? ''); return x + (x.endsWith('.') ? '' : punto); }); // «S.L.» al final de una frase no lleva dos puntos seguidos
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  // Sin escuchar el toque, el iPhone no enseña el botón hundido (:active).
  document.addEventListener('touchstart', () => {}, { passive: true });

  /* Abierto o cerrado */
  let abierto = true;
  function pintarEstado() {
    const e = estadoHorario(D.horario, D.cierres, new Date(), D.festivos, D.anios);
    abierto = e.abierto;
    const corta = (h) => h.replace(/^0/, '');
    let detalle = '';
    if (e.dudoso) detalle = e.tramos.map((x) => pon(t.hoyTramo, { a: corta(x.abre), b: corta(x.cierra) })).join(t.hoyUne);
    else if (e.abierto) detalle = pon(t.hasta, { h: corta(e.cierra) });
    else if (e.abre) {
      const v = { h: corta(e.abre), dia: t.dias[e.dia] };
      if (e.dias > 6) detalle = pon(t.abreFecha, { fecha: new Date(`${e.iso}T12:00:00Z`).toLocaleDateString(D.idioma, { day: 'numeric', month: 'long' }) }).replace(/ el (?=(1|11) de )/, D.idioma === 'ca' ? ' l’' : '$&');
      else detalle = pon([t.abreHoy, t.abreManana][e.dias] || t.abreDia, v);
    }
    const rotulo = e.dudoso ? t.hoyDe : e.abierto ? t.abierto : e.festivo ? t.festivo : t.cerrado;
    const poner = (caja, coma = ',') => {
      caja.innerHTML = '<strong></strong> <span></span>';
      $('strong', caja).textContent = rotulo + (detalle ? coma : '');
      $('span', caja).textContent = detalle;
    };
    $('#estado').dataset.abierto = e.abierto && !e.dudoso;
    // Con el taller cerrado nadie coge el teléfono: los avisos mandan a la asistencia del seguro.
    $$('.a-quien').forEach((s) => { s.textContent = e.abierto ? t.llamanos : t.llamaSeguro; });
    $$('.aviso-llamar').forEach((b) => { b.hidden = !e.abierto; });
    poner($('#estado'));
    // En festivo o vacaciones el horario de hoy no vale: en su lugar, el cartel dice cuándo abre.
    const especial = Boolean(e.festivo || e.vacaciones);
    $('#hoy-cerrado').hidden = !especial;
    if (especial) poner($('#hoy-cerrado'));
    const hoy = diaDeHoy();
    $$('.horario tr').forEach((f) => {
      const es = !especial && f.dataset.dias.split(' ').includes(hoy);
      f.classList.toggle('hoy', es);
      $('.es-hoy', f).textContent = es ? t.hoy : '';
    });
    // El cartel lo dice bajo su título. En festivo ya lo dice su aviso, y si no se sabe si es festivo, no se dice nada.
    const ahora = $('#ahora');
    ahora.hidden = e.dudoso || especial;
    ahora.innerHTML = '<strong></strong>';
    ahora.firstChild.textContent = rotulo;
    if (detalle) ahora.append(`, ${detalle}`);
  }

  /* La franja de arriba ocupa de una a tres líneas: los saltos dentro de la página cuentan con lo que mide */
  const laFranja = $('.franja');
  function medirFranja(deNuevo) {
    if (!laFranja) return;
    const raiz = document.documentElement.style;
    if (deNuevo) raiz.removeProperty('--franja');
    raiz.setProperty('--franja', `${laFranja.offsetHeight}px`);
  }
  medirFranja();
  document.fonts.ready.then(() => medirFranja(true));
  addEventListener('resize', () => medirFranja(true));

  const BARRA = 122; // lo que tapa la barra de abajo con el mensaje empezado

  if (D.horario) { // sin horario (bocetos) se queda la población
    pintarEstado();
    setInterval(() => { const antes = abierto; pintarEstado(); if (abierto !== antes) pintar(); }, 60000);
  }

  /* Selección */
  const marcados = {};          // zona -> Set de síntomas
  const libres = {};            // zona -> texto escrito
  const pedidas = new Set();    // revisión e ITV: cuentan aunque no se marque nada dentro
  let actual = null;
  D.zonas.forEach((z) => { marcados[z.id] = new Set(); });
  const zona = (id) => D.zonas.find((z) => z.id === id);
  // Las piezas de una zona que el taller no ofrece siguen en el dibujo: nunca se encienden.
  const vacia = (id) => !marcados[id]?.size && !(libres[id] || '').trim();
  const activa = (id) => id === actual || pedidas.has(id) || !vacia(id);

  function mensaje() {
    const lineas = [];
    let problema = false;
    let peligro = false;
    for (const z of D.zonas) {
      if (!activa(z.id)) continue;
      if (z.problema) problema = true;
      if (z.peligro.some((i) => marcados[z.id].has(i))) peligro = true;
      const min = (s) => s.charAt(0).toLowerCase() + s.slice(1);
      const detalle = z.sintomas.filter((_, i) => marcados[z.id].has(i)).map(min).join(', ') || (libres[z.id] || '').trim();
      lineas.push(`- ${z.mensaje || z.nombre}${detalle ? `: ${detalle}` : ''}`);
    }
    const coche = $('#coche').value.trim();
    if (!lineas.length && !coche) return t.vacio;
    const inicio = lineas.length && !problema ? t.msgCita : t.msgProblema;
    return `${inicio}${coche ? ` (${coche})` : ''}${lineas.length ? `:\n${lineas.join('\n')}` : '.'}\n${!peligro ? t.msgFin : abierto ? t.msgPeligro : t.msgPeligroCerrado}`;
  }

  /* La burbuja se escribe sola */
  const burbuja = $('#burbuja');
  let turno = 0;
  let anuncioPendiente;
  function escribir(texto) {
    const mio = ++turno;
    const antes = burbuja.textContent;
    let i = 0;
    while (i < antes.length && antes[i] === texto[i]) i++;
    if (calma.matches || document.activeElement === $('#coche')) { burbuja.textContent = texto; return; }
    const paso = Math.max(1, Math.ceil((texto.length - i) / 28));
    (function sigue() {
      if (mio !== turno) return;
      burbuja.textContent = texto.slice(0, i);
      if (i < texto.length) { i = Math.min(texto.length, i + paso); setTimeout(sigue, 16); }
    })();
  }
  /* En el móvil, un resumen del mensaje encima de los botones mientras la burbuja no se ve */
  const tira = $('#tira');
  let burbujaVisible = false;
  function pintarTira() {
    const lineas = mensaje().split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
    tira.hidden = burbujaVisible || !lineas.length;
    $('span', tira).textContent = lineas.join(' ·\u00a0\u00a0');
  }
  new IntersectionObserver((vistas) => { burbujaVisible = vistas.at(-1).isIntersecting; pintarTira(); }, { rootMargin: `0px 0px -${BARRA}px` }).observe(burbuja);
  tira.addEventListener('click', () => $('.mensaje').scrollIntoView({ block: 'start', behavior: calma.matches ? 'auto' : 'smooth' }));

  const anunciar = (s) => { $('#anuncio').textContent = s; };

  function pintar() {
    const texto = mensaje();
    escribir(texto);
    pintarTira();
    $$('[data-pieza]').forEach((p) => p.classList.toggle('luz', activa(p.dataset.pieza)));
    $$('[data-zona]').forEach((b) => {
      const id = b.dataset.zona;
      b.setAttribute('aria-pressed', id === actual);
      b.classList.toggle('luz', activa(id));
      const c = $('.cuenta', b);
      if (c) { c.textContent = marcados[id].size || ''; c.hidden = !marcados[id].size; }
      else b.setAttribute('aria-label', marcados[id].size ? pon(t.marcados, { zona: zona(id).nombre, n: marcados[id].size }) : zona(id).nombre);
    });
    $$('[data-servicio]').forEach((b) => { const si = activa(b.dataset.servicio); b.closest('li').classList.toggle('luz', si); b.setAttribute('aria-pressed', si); });
    $$('.panel').forEach((p) => { p.hidden = p.id !== `panel-${actual}`; });
    $$('[data-aviso]').forEach((a) => {
      const [id, i] = a.dataset.aviso.split('-');
      a.hidden = !marcados[id].has(Number(i)) || !(id === actual || a.classList.contains('peligro'));
      a.classList.toggle('de-otra', id !== actual);
    });
    $('#borrar').hidden = texto === t.vacio;
    $$('[data-wa]').forEach((a) => { a.href = `https://wa.me/${D.whatsapp}?text=${encodeURIComponent(texto)}`; });
  }

  let ultimoToque = -1000;
  let mirando = null; // revisión o ITV, si se ha llegado desde su servicio
  function elegir(id, mover) {
    const z = zona(id);
    const doble = performance.now() - ultimoToque < 400; // un doble toque nervioso cuenta como uno
    ultimoToque = performance.now();
    if (id === actual && vacia(id)) {
      if (doble) return;
      actual = null;
      pedidas.delete(id);
      pintar();
      anunciar(pon(t.anuncioFuera, { zona: z.nombre }));
      return;
    }
    actual = id;
    mirando = null;
    // Si al entrar ya había un peligro marcado aquí, su aviso va arriba: debajo de los síntomas quedaría fuera de la pantalla.
    $$('[data-aviso].peligro').forEach((a) => { const [z2, i] = a.dataset.aviso.split('-'); a.classList.toggle('previo', z2 === id && marcados[id].has(Number(i))); });
    if (!z.problema) pedidas.add(id);
    pintar();
    anunciar(pon(z.sintomas.length ? t.anuncio : t.anuncioLibre, { zona: z.nombre, n: z.sintomas.length }));
    if (mover) acercar($(`#panel-${id}`));
  }
  // En el móvil, baja lo justo para ver los síntomas y se para en cuanto el dibujo toca arriba: nunca lo tapa.
  // Solo en una pantalla muy baja sigue un poco más, hasta que se vean el título y el primer síntoma.
  function acercar(panel, desdeAbajo = false) {
    const abajo = (e) => e.getBoundingClientRect().bottom;
    const suelo = innerHeight - Math.max(BARRA, $('.barra').getBoundingClientRect().height + 8);
    const coche = $('#placa .coche');
    const hastaElDibujo = coche.getBoundingClientRect().top - parseFloat(getComputedStyle(coche).scrollMarginTop);
    const todo = Math.max(abajo(panel), ...$$('.aviso:not(.de-otra):not([hidden])').map(abajo)) - suelo; // con su aviso, si ya estaba marcado
    const primero = ($('label, textarea', panel) || panel).getBoundingClientRect();
    const minimo = Math.min(primero.bottom, primero.top + 64) - suelo; // de un cuadro de texto basta el principio
    const baja = Math.max(desdeAbajo ? hastaElDibujo : Math.min(Math.max(0, hastaElDibujo), todo), minimo);
    if (baja > 0 || desdeAbajo) scrollBy({ top: baja, behavior: calma.matches ? 'auto' : 'smooth' });
  }

  $$('.opcion').forEach((b) => b.addEventListener('click', () => elegir(b.dataset.zona, true)));

  // Tras el primer toque la página baja, y el segundo de un doble toque nervioso cae en otra cosa: ese no cuenta.
  let previo = { t: -1000, x: 0, y: 0 };
  document.addEventListener('click', (e) => {
    if (!e.detail) return; // con el teclado no pasa
    if (performance.now() - previo.t < 400 && Math.hypot(e.clientX - previo.x, e.clientY - previo.y) < 24) { e.preventDefault(); e.stopPropagation(); return; }
    previo = e.target.closest('[data-zona]') ? { t: performance.now(), x: e.clientX, y: e.clientY } : { t: -1000, x: 0, y: 0 };
  }, true);

  /* De un servicio, arriba: al coche, con su zona elegida y el teclado en sus síntomas */
  const ancha = matchMedia('(min-width: 1040px)');
  $$('[data-servicio]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.servicio;
    // Los síntomas y el mensaje crecen más arriba: que el navegador no corrija la bajada por su cuenta.
    const raiz = document.documentElement.style;
    raiz.overflowAnchor = 'none';
    setTimeout(() => { raiz.overflowAnchor = ''; }, 1500);
    if (id !== actual) { // tocar lo ya elegido no lo quita: solo lleva a verlo
      // Ir mirando servicios no llena el mensaje: se quita el anterior si no se marcó nada en él.
      if (mirando && vacia(mirando)) pedidas.delete(mirando);
      const nuevo = !pedidas.has(id);
      elegir(id, false);
      if (nuevo) mirando = id;
    }
    const panel = $(`#panel-${id}`);
    if (ancha.matches) $('.averia').scrollIntoView({ block: 'start', behavior: calma.matches ? 'auto' : 'smooth' });
    else acercar(panel, true);
    $('input, textarea', panel)?.focus({ preventScroll: true });
  }));

  /* El coche: ratón, dedo y teclado (flechas para moverse, Intro para elegir) */
  const zonas = $$('.coche .zona');
  zonas.forEach((g, i) => {
    g.addEventListener('click', () => elegir(g.dataset.zona, true));
    g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') resaltar(g.dataset.zona); });
    g.addEventListener('pointerleave', () => resaltar(null));
    g.addEventListener('focus', () => { if (g.matches(':focus-visible')) resaltar(g.dataset.zona, true); });
    g.addEventListener('blur', () => resaltar(null));
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(g.dataset.zona, false); return; }
      const salto = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: zonas.length - 1 }[e.key];
      if (salto === undefined) return;
      e.preventDefault();
      const destino = zonas[(salto + zonas.length) % zonas.length];
      zonas.forEach((x) => x.setAttribute('tabindex', x === destino ? 0 : -1));
      destino.focus();
    });
  });
  function resaltar(id, foco = false) {
    $$('[data-pieza]').forEach((p) => {
      p.classList.toggle('encima', p.dataset.pieza === id);
      p.classList.toggle('foco', foco && p.dataset.pieza === id);
    });
  }

  document.addEventListener('change', (e) => {
    const c = e.target;
    if (!c.dataset.de) return;
    marcados[c.dataset.de][c.checked ? 'add' : 'delete'](Number(c.value));
    // Recién desmarcado y vuelto a marcar, sale debajo: arriba movería los síntomas bajo el dedo.
    if (!c.checked) $(`[data-aviso="${c.dataset.de}-${c.value}"]`)?.classList.remove('previo');
    pintar();
    const aviso = c.checked && $(`[data-aviso="${c.dataset.de}-${c.value}"] p`);
    if (aviso) aviso.parentElement.scrollIntoView({ block: 'nearest', behavior: calma.matches ? 'auto' : 'smooth' });
    clearTimeout(anuncioPendiente);
    anuncioPendiente = setTimeout(() => anunciar(`${aviso ? `${aviso.textContent} ` : ''}${pon(t.anuncioMensaje, { m: mensaje() })}`), 500);
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset.libre) { libres[e.target.dataset.libre] = e.target.value; pintar(); }
    if (e.target.id === 'coche') pintar();
  });
  $('#borrar').addEventListener('click', () => {
    Object.values(marcados).forEach((s) => s.clear());
    Object.keys(libres).forEach((k) => delete libres[k]);
    pedidas.clear();
    $$('.panel input').forEach((c) => { c.checked = false; });
    $$('.panel textarea').forEach((c) => { c.value = ''; });
    $('#coche').value = '';
    actual = null;
    pintar();
    ($$('.opcion').find((b) => b.offsetParent) || $('.opcion')).focus();
  });

  /* La fachada: el nombre, lo más grande que quepa en una, dos o tres líneas, asoma por detrás del tejado */
  const escena = $('.escena');
  const grande = $('.grande');
  let enGrande = grande?.textContent;
  let tapa = 0;
  let medida = 0;
  const lienzo = document.createElement('canvas').getContext('2d');
  const partes = (k, l) => (k === 1 ? [[l.join(' ')]] : l.slice(0, l.length - k + 1).flatMap((_, i) => partes(k - 1, l.slice(i + 1)).map((r) => [l.slice(0, i + 1).join(' '), ...r])));
  function pintarGrande() {
    const edificio = $('.edificio', escena);
    const W = escena.clientWidth;
    const movil = W < 700;
    medida = W;
    lienzo.font = '800 100px Overpass, "Segoe UI", Arial, sans-serif'; // la misma lista que la página: si la letra tarda o no llega, mide la que se ve
    const ancho = (s) => lienzo.measureText(s).width - s.length * 3.5;
    const palabras = enGrande.split(' ');
    let px = 0;
    let lineas;
    const entera = escena.classList.contains('entera');
    // Con el móvil tumbado, que quede sitio para el edificio. En el ordenador, la foto sin recortar necesita más: va entera.
    const tope = entera && !movil ? Math.min(230, Math.max(96, innerHeight * .3)) : Math.min(movil ? 190 : 260, Math.max(96, innerHeight * .4));
    for (let k = 1; k <= Math.min(3, palabras.length); k++) for (const l of partes(k, palabras)) {
      const cabe = Math.min((W - (movil ? 32 : 96)) / Math.max(...l.map(ancho)) * 100, tope / (k * .84), movil ? 104 : 230);
      if (cabe > px * 1.06) { px = cabe; lineas = l; }
    }
    grande.replaceChildren(...lineas.map((x) => { const s = document.createElement('span'); s.textContent = x; return s; }));
    grande.style.fontSize = `${px}px`;
    grande.classList.add('medido'); // ya sabe qué va en cada línea
    // Lo que tapa el tejado: un poco del pie de las letras. Si la última línea baja de la raya, menos: si no, «Puig» se lee «Puia».
    const { fontBoundingBoxAscent: sube, fontBoundingBoxDescent: baja } = lienzo.measureText('H');
    const linea = px * .84;
    const base = linea / 2 + (sube - baja) / 200 * px;
    // Una tilde en mayúscula asoma por encima de su línea, y la escena recorta: se le hace sitio.
    grande.style.paddingTop = '';
    const asoma = lienzo.measureText(lineas[0]).actualBoundingBoxAscent * px / 100 - base;
    grande.style.paddingTop = `${Math.max(parseFloat(getComputedStyle(grande).paddingTop), asoma + 10)}px`;
    // Dos líneas que se tocarían (el rabo de una «g» con una «t», una tilde con la línea de arriba) se separan lo justo.
    const glifos = (s) => [...s].map((c, i, l) => { const x = ancho(l.slice(0, i).join('')) - ancho(s) / 2; const m = lienzo.measureText(c); return { x, fin: x + m.width, sube: m.actualBoundingBoxAscent, baja: m.actualBoundingBoxDescent }; });
    lineas.slice(1).forEach((abajo, i) => {
      const otros = glifos(abajo);
      const falta = Math.max(0, ...glifos(lineas[i]).flatMap((a) => otros.filter((b) => a.x < b.fin && b.x < a.fin).map((b) => a.baja + b.sube - 82)));
      grande.children[i + 1].style.marginTop = `${falta * px / 100}px`;
    });
    const ultima = lineas.at(-1);
    const BAJAN = /[gjpqyçÇ,;()]/;
    let aire = px * (entera ? .3 : BAJAN.test(ultima) ? .12 : -.075);
    // Donde el tejado sube, como en los pilares, taparía el rabo entero, o el pie de una «L»: las letras que caen encima mandan.
    const ancha = edificio ? edificio.clientWidth : W;
    const izquierda = (ancha - ancho(ultima) * px / 100) / 2;
    const { raya = 0, pilares = [] } = JSON.parse(escena.dataset.tejado || '{}');
    [...ultima].forEach((letra, i) => {
      const [a, b] = [ultima.slice(0, i), ultima.slice(0, i + 1)].map((s) => (izquierda + ancho(s) * px / 100) / ancha);
      for (const [x0, x1, alto] of pilares) if (a < x1 && b > x0) aire = Math.max(aire, alto * ancha + px * (BAJAN.test(letra) ? .09 : /[ELZz2]/.test(letra) ? -.075 : -.17));
    });
    if (edificio) edificio.style.marginTop = `${base - linea + aire - ancha * raya}px`;
    tapa = entera || !edificio ? 0 : Math.min(linea * 1.1, grande.offsetHeight * .8);
    subirGrande();
  }
  // Al bajar la página, el nombre se va escondiendo tras el tejado. Con «reducir movimiento», no se mueve. La subida al abrir va en el CSS.
  function subirGrande() {
    const k = calma.matches ? 0 : Math.min(1, scrollY / (escena.offsetHeight * .85));
    grande.style.transform = k ? `translateY(${(k * tapa).toFixed(1)}px)` : '';
  }
  function ponerGrande(nombre) { if (escena && nombre !== enGrande) { enGrande = nombre; pintarGrande(); } }
  if (escena) {
    pintarGrande();
    // En el fotograma siguiente: cambiar el alto mientras se mide deja un aviso en la consola del navegador.
    new ResizeObserver(() => { if (escena.clientWidth !== medida) requestAnimationFrame(pintarGrande); }).observe(escena);
    document.fonts.ready.then(pintarGrande); // con la letra ya cargada, que mide otra cosa
    addEventListener('scroll', () => requestAnimationFrame(subirGrande), { passive: true });
    calma.addEventListener('change', subirGrande);
  }

  /* Solo en la muestra: los botones explican lo que harían */
  const demo = $('#demo');
  if (demo) {
    $$('[data-demo]').forEach((b) => b.addEventListener('click', () => {
      const tipo = b.dataset.demo;
      $('#demo-titulo').textContent = t.demo[tipo].titulo;
      $('#demo-texto').textContent = t.demo[tipo].texto;
      $('#demo-chat').hidden = tipo !== 'whatsapp';
      $('#demo-mensaje').textContent = mensaje();
      demo.showModal();
      demo.scrollTop = 0;
    }));
    $('#demo-cerrar').addEventListener('click', () => demo.close());
    demo.addEventListener('click', (e) => { if (e.target === demo) demo.close(); });
  }

  /* Solo en la muestra: el nombre de quien tiene un taller, en la portada y en el título de la página.
     Siempre como texto, nunca como código. No se guarda ni se envía: solo va en el WhatsApp a Nil, si lo manda. */
  const campos = $$('[data-nombre]');
  const suNombre = () => campos[0]?.value.replace(/\s+/g, ' ').trim().slice(0, 40) || '';
  const deNil = $$('[data-nil]').map((a) => ({ a, href: a.href, texto: a.textContent }));
  const franja = $('.franja p');
  const frases = (s) => s.replace(/\. (.+)/, '. <span>$1</span>'); // si no cabe, se parte entre las dos
  const original = $('#puesto')?.textContent;

  const textos = campos.length ? { franja: franja.innerHTML, pie: $('#pie-muestra').textContent } : {};
  // El título de la página cambia al salir del campo, no a cada letra.
  function ponerCabecera() {
    $('#puesto').textContent = suNombre() || original;
  }
  function ponerNombre() {
    const taller = suNombre();
    ponerGrande(taller || original);
    if (document.activeElement !== campos[0]) ponerCabecera();
    franja.innerHTML = taller ? frases(t.conNombre.franja) : textos.franja;
    medirFranja();
    $('#pie-muestra').textContent = taller ? pon(t.conNombre.pie, D) : textos.pie;
    deNil.forEach(({ a, href, texto }) => {
      a.href = taller ? `${href.split('?')[0]}?text=${encodeURIComponent(pon(t.conNombre.mensaje, { nil: D.nil, taller }))}` : href;
      if (a.dataset.nil !== 'fijo') a.textContent = taller ? t.conNombre.quiero : texto; // «Pedirla por WhatsApp» no cambia
    });
  }
  campos[0]?.addEventListener('blur', ponerCabecera);
  function verNombre() {
    const abajo = $('#tu-taller');
    if (!suNombre()) { abajo.focus(); return; }
    abajo.blur();
    scrollTo({ top: 0, behavior: calma.matches ? 'auto' : 'smooth' });
    anunciar(t.conNombre.franja);
  }
  campos.forEach((c) => {
    c.addEventListener('input', () => { campos.forEach((x) => { if (x !== c) x.value = c.value; }); ponerNombre(); });
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { if (c.id === 'tu-taller') verNombre(); else c.blur(); } });
  });
  $('#ver-nombre')?.addEventListener('click', verNombre);

  /* Al cambiar de idioma, lo elegido viaja en la parte # del enlace: no se envía a ningún servidor ni se guarda */
  $$('.idiomas a').forEach((a) => a.addEventListener('click', () => {
    const m = Object.fromEntries(D.zonas.map((z) => [z.id, [...marcados[z.id]]]));
    a.hash = mensaje() === t.vacio && !suNombre() ? '' : `s=${encodeURIComponent(JSON.stringify({ m, l: libres, p: [...pedidas], c: $('#coche').value, a: actual, n: suNombre() }))}`;
  }));
  function recuperar() {
    if (!location.hash.startsWith('#s=')) return;
    const traido = location.hash.slice(3);
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const s = JSON.parse(decodeURIComponent(traido));
      for (const { id, problema } of D.zonas) {
        for (const c of $$(`#panel-${id} input`)) if (s.m[id]?.includes(Number(c.value))) { c.checked = true; marcados[id].add(Number(c.value)); }
        const campo = $(`#libre-${id}`);
        if (campo && s.l[id]) { campo.value = String(s.l[id]).slice(0, 300); libres[id] = campo.value; }
        if (!problema && s.p.includes(id)) pedidas.add(id);
        if (s.a === id) actual = id;
      }
      $('#coche').value = String(s.c || '').slice(0, 60);
      if (s.n && campos.length) { campos.forEach((c) => { c.value = String(s.n).slice(0, 40); }); ponerNombre(); }
    } catch { /* un enlace cortado: se empieza de cero */ }
  }

  recuperar();
  pintar();
})();
