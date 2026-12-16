import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import { zipSync } from 'fflate';

/* Aba "Desmontar": cada página vira uma peça (cor = arquivo de origem). */
export function initPages({ $, job, save, esc, SHAPE }) {
  let P = [], uid = 0, nsrc = 0;
  const S = new Set();
  const isPdf = (f) => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
  const isImg = (f) => /^image\/(png|jpe?g)$/i.test(f.type) || /\.(png|jpe?g)$/i.test(f.name);
  const toBlob = (c, t, q) => new Promise((r) => c.toBlob(r, t, q));

  /* Desenha a peça já girada. max = lado maior em px. */
  async function render(p, max, gray) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), s = p.src;
    const white = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); };
    if (s.img) {
      const b = await createImageBitmap(new Blob([s.buf])), k = Math.min(1, max / Math.max(b.width, b.height));
      const w = Math.round(b.width * k), h = Math.round(b.height * k), q = p.rot % 180;
      c.width = q ? h : w; c.height = q ? w : h; white();
      x.translate(c.width / 2, c.height / 2); x.rotate((p.rot * Math.PI) / 180);
      x.drawImage(b, -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      const pg = await s.doc.getPage(p.i + 1), v0 = pg.getViewport({ scale: 1 });
      const v = pg.getViewport({ scale: max / Math.max(v0.width, v0.height), rotation: (pg.rotate + p.rot) % 360 });
      c.width = Math.round(v.width); c.height = Math.round(v.height); white();
      await pg.render({ canvasContext: x, viewport: v }).promise;
    }
    if (gray) { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#888'; x.fillRect(0, 0, c.width, c.height); }
    return c;
  }
  const thumb = async (p) => { p.t = (await render(p, 260)).toDataURL('image/jpeg', 0.7); };

  async function add(list) {
    const ok = list.filter((f) => isPdf(f) || isImg(f));
    if (!ok.length) return job('Aqui entram PDFs, PNG e JPG.', 0, 'err');
    $('#job').hidden = true;
    try {
      for (const f of ok) {
        const buf = await f.arrayBuffer();
        if (isImg(f) && !isPdf(f)) {
          const p = { id: ++uid, rot: 0, src: { name: f.name, buf, img: true, png: /png/i.test(f.type) || /\.png$/i.test(f.name), c: nsrc++ % 6 } };
          await thumb(p); P.push(p); draw(); continue;
        }
        let doc = null, pw, locked = false;
        for (;;) {
          try { doc = await pdfjs.getDocument({ data: buf.slice(0), password: pw }).promise; break; }
          catch (e) {
            if (e.name !== 'PasswordException') throw e;
            locked = true; pw = prompt(`"${f.name}" tem senha. Digite para destravar:`);
            if (pw === null) break;
          }
        }
        if (!doc) continue;
        const src = { name: f.name, buf, doc, locked, c: nsrc++ % 6 };
        for (let n = 1; n <= doc.numPages; n++) {
          job(`Lendo ${f.name}: ${n} de ${doc.numPages}`, (n / doc.numPages) * 100);
          const p = { id: ++uid, rot: 0, i: n - 1, src }; await thumb(p); P.push(p); draw();
        }
      }
      $('#job').hidden = true;
    } catch (e) { job('Erro ao ler: ' + e.message, 0, 'err'); }
  }

  function draw(win = false) {
    const cols = innerWidth < 480 ? 2 : 3, n = P.length, total = Math.max(6, Math.ceil((n + 1) / cols) * cols);
    const g = $('#pgrid'); g.style.setProperty('--cols', cols); g.style.setProperty('--kp', cols === 2 ? '9%' : '6%');
    let h = '';
    for (let i = 0; i < total; i++) {
      if (i < n) {
        const p = P[i], on = S.has(p.id);
        h += `<div class="piece p${p.src.c}${on ? ' on' : ''}${win ? ' win' : ''}" data-id="${p.id}" role="button" tabindex="0" aria-pressed="${on}" title="${esc(p.src.name)}" style="--d:${i * 40}ms">${SHAPE}<div class="pc"><img src="${p.t}" alt="Página ${i + 1}"><small>pág ${i + 1}</small><div class="pb"><button data-a="l" aria-label="Mover para trás">‹</button><button data-a="rot" aria-label="Girar">↻</button><button data-a="rm" aria-label="Remover">✕</button><button data-a="r" aria-label="Mover para frente">›</button></div></div></div>`;
      } else h += `<label class="piece gap" for="pick3" aria-label="Adicionar PDF ou imagem">${SHAPE}<span class="pc plus">+</span></label>`;
    }
    g.innerHTML = h;
    const go = $('#pg-go'); go.disabled = !n; go.textContent = n ? `Montar ${n} peça${n > 1 ? 's' : ''}` : 'Adicione PDFs ou imagens';
  }

  const grid = $('#pgrid');
  async function act(el, b) {
    const id = +el.dataset.id, i = P.findIndex((p) => p.id === id);
    if (!b) S.has(id) ? S.delete(id) : S.add(id);
    else {
      const a = b.dataset.a;
      if (a === 'rm') { P.splice(i, 1); S.delete(id); }
      if (a === 'l' && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
      if (a === 'r' && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
      if (a === 'rot') { P[i].rot = (P[i].rot + 90) % 360; await thumb(P[i]); }
    }
    draw();
  }
  grid.addEventListener('click', (e) => { const el = e.target.closest('.piece:not(.gap)'); if (el) act(el, e.target.closest('button')); });
  grid.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('piece') && !e.target.classList.contains('gap')) { e.preventDefault(); act(e.target, null); }
  });
  $('#pick3').addEventListener('change', (e) => { const l = [...e.target.files]; e.target.value = ''; add(l); });
  $('#pg-clear').onclick = () => { P = []; S.clear(); draw(); };
  matchMedia('(max-width:479px)').addEventListener('change', () => draw());

  /* ---------- Montagem ---------- */
  async function pdf(list, mode) {
    const out = await PDFDocument.create();
    for (let k = 0; k < list.length; k++) {
      const p = list[k], s = p.src;
      job(`Montando ${k + 1} de ${list.length}`, (k / list.length) * 100);
      if (mode !== 'keep' || s.locked) {
        const small = mode !== 'keep', c = await render(p, small ? 1500 : 2000, mode === 'gray');
        const img = await out.embedJpg(await (await toBlob(c, 'image/jpeg', small ? 0.6 : 0.85)).arrayBuffer());
        const f = 842 / Math.max(c.width, c.height), pg = out.addPage([c.width * f, c.height * f]);
        pg.drawImage(img, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() });
      } else if (s.img) {
        const img = await (s.png ? out.embedPng(s.buf) : out.embedJpg(s.buf)), pg = out.addPage([img.width, img.height]);
        pg.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height }); pg.setRotation(degrees(p.rot));
      } else {
        s.lib ||= await PDFDocument.load(s.buf, { ignoreEncryption: true });
        const [pg] = await out.copyPages(s.lib, [p.i]);
        pg.setRotation(degrees((pg.getRotation().angle + p.rot) % 360)); out.addPage(pg);
      }
    }
    return out.save();
  }
  const savePdf = async (list, mode, name) => save(new Blob([await pdf(list, mode)], { type: 'application/pdf' }), name);

  async function run(id) {
    closeMenu();
    const tgt = S.size ? P.filter((p) => S.has(p.id)) : P;
    try {
      job('Montando…', 2);
      if (id === 'ext' && !S.size) throw new Error('toque numa peça para marcá-la e tente de novo.');
      if (id === 'pdf') await savePdf(P, 'keep', 'montado.pdf');
      else if (id === 'rev') await savePdf([...P].reverse(), 'keep', 'invertido.pdf');
      else if (id === 'ext') await savePdf(tgt, 'keep', 'extraido.pdf');
      else if (id === 'small') await savePdf(P, 'small', 'leve.pdf');
      else if (id === 'gray') await savePdf(P, 'gray', 'preto-e-branco.pdf');
      else {
        const files = {};
        for (let k = 0; k < tgt.length; k++) {
          job(`Preparando ${k + 1} de ${tgt.length}`, (k / tgt.length) * 100);
          const n = String(P.indexOf(tgt[k]) + 1).padStart(2, '0');
          files[`pag-${n}.${id === 'split' ? 'pdf' : id}`] = id === 'split' ? await pdf([tgt[k]], 'keep')
            : new Uint8Array(await (await toBlob(await render(tgt[k], 2200), id === 'png' ? 'image/png' : 'image/jpeg', 0.92)).arrayBuffer());
        }
        const names = Object.keys(files);
        if (names.length === 1) save(new Blob([files[names[0]]]), names[0]);
        else save(new Blob([zipSync(files, { level: 0 })]), id === 'split' ? 'paginas.zip' : 'imagens.zip');
      }
      job('Pronto! O download começou.', 100, 'ok'); draw(true);
    } catch (e) { job('Erro: ' + e.message, 0, 'err'); }
  }

  /* ---------- Cubo de ações ---------- */
  const OPTS = [{ id: 'pdf', l: 'PDF', s: 'Montar tudo' }, { id: 'ext', l: 'EXTRAIR', s: 'Só marcadas' }, { id: 'split', l: 'DIVIDIR', s: '1 PDF por peça' },
    { id: 'png', l: 'PNG', s: 'Imagens' }, { id: 'x', l: '✕', s: 'Cancelar', c: 1 }, { id: 'jpg', l: 'JPG', s: 'Imagens' },
    { id: 'small', l: 'LEVE', s: 'Comprime, vira imagem' }, { id: 'gray', l: 'P&B', s: 'Comprime, vira imagem' }, { id: 'rev', l: 'INVERSO', s: 'Ordem invertida' }];
  function openMenu() {
    if (!P.length) return;
    let j = 0;
    $('#w2-svg').innerHTML = '<div class="deck n3" style="--n:3">' + OPTS.map((o, i) =>
      `<button class="tile ${o.c ? 'k' : 't' + (j++ % 6)}" data-id="${o.id}" style="--d:${i * 45}ms"><span>${o.l}</span><small>${o.s}</small></button>`).join('') + '</div>';
    $('#w2-cap').textContent = `${P.length} peças, ${S.size} marcadas (dividir e imagens usam as marcadas, se houver)`;
    $('#wheel2').hidden = false; $('#wheel2 .tile').focus({ preventScroll: true });
  }
  const closeMenu = () => { $('#wheel2').hidden = true; };
  $('#pg-go').onclick = openMenu;
  $('#wheel2').addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t && t.dataset.id !== 'x') run(t.dataset.id); else closeMenu(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  draw();
  return { add };
}
