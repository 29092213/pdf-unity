import './style.css';
import { initPages } from './pages.js';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Document, Packer, Paragraph, PageBreak } from 'docx';
import * as XLSX from 'xlsx';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const $ = (s) => document.querySelector(s);
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const baseName = (f) => f.name.replace(/\.[^.]+$/, '');
const kind = (f) => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name) ? 'pdf'
  : /^video\//.test(f.type) || /\.(dav|mp4|avi|mkv|mov|webm|wmv|flv|mpe?g|3gp)$/i.test(f.name) ? 'video' : null;
function save(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function job(text, p = 0, cls = '') {
  const j = $('#job'); j.hidden = false; j.className = 'job ' + cls;
  $('#job-t').textContent = text; $('#job-p').value = p;
}

/* ---------- Arquivos ---------- */
let files = [];
const FMT = {
  pdf: [{ id: 'docx', l: 'DOCX', s: 'Word' }, { id: 'ods', l: 'ODS', s: 'Planilha' }, { id: 'txt', l: 'TXT', s: 'Texto' }],
  video: [{ id: 'mp4', l: 'MP4', s: 'Padrão' }, { id: 'mkv', l: 'MKV', s: 'Matroska' }, { id: 'avi', l: 'AVI', s: 'Clássico' },
    { id: 'mov', l: 'MOV', s: 'Apple' }, { id: 'webm', l: 'WEBM', s: 'Web' }, { id: 'mp3', l: 'MP3', s: 'Só áudio' }, { id: 'gif', l: 'GIF', s: 'Animado' }, { id: 'wmv', l: 'WMV', s: 'Windows' }]
};
function addFiles(list) {
  const ok = list.filter(kind);
  if (!ok.length) return job('Formato não suportado. Use PDF ou vídeo (MP4, DAV, AVI, MKV, MOV, WebM).', 0, 'err');
  const k = kind(ok[0]);
  if (files.length && kind(files[0]) !== k) files = [];
  files.push(...ok.filter((f) => kind(f) === k));
  $('#job').hidden = true; render(); openWheel();
}
function render() {
  $('#tray').hidden = !files.length;
  const ul = $('#list'); ul.innerHTML = '';
  files.forEach((f, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="n"></span><span class="s">${mb(f.size)}</span>` +
      (kind(f) === 'pdf' ? `<button data-a="up" data-i="${i}" aria-label="Subir">↑</button><button data-a="down" data-i="${i}" aria-label="Descer">↓</button>` : '') +
      `<button data-a="rm" data-i="${i}" aria-label="Remover">✕</button>`;
    li.querySelector('.n').textContent = f.name; ul.append(li);
  });
}
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +b.dataset.i, a = b.dataset.a;
  if (a === 'rm') files.splice(i, 1);
  if (a === 'up' && i > 0) [files[i - 1], files[i]] = [files[i], files[i - 1]];
  if (a === 'down' && i < files.length - 1) [files[i + 1], files[i]] = [files[i], files[i + 1]];
  render();
});
$('#pick').addEventListener('change', (e) => { const l = [...e.target.files]; e.target.value = ''; addFiles(l); });
$('#drop').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } });
$('#clear').onclick = () => { files = []; render(); };
$('#open').onclick = () => openWheel();
['dragover', 'dragenter'].forEach((ev) => window.addEventListener(ev, (e) => { e.preventDefault(); $('#drop').classList.add('over'); $('#puzzle').classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => window.addEventListener(ev, () => { $('#drop').classList.remove('over'); $('#puzzle').classList.remove('over'); }));
window.addEventListener('drop', (e) => { e.preventDefault(); const l = [...e.dataTransfer.files]; tab === 'pages' ? pages.add(l) : tab === 'merge' ? addPuzzle(l) : addFiles(l); });

/* ---------- Cubo de formatos ---------- */
function openWheel() {
  if (!files.length) return;
  const k = kind(files[0]);
  const opts = [...(k === 'pdf' && files.length > 1 ? [{ id: 'merge', l: 'JUNTAR', s: files.length + ' PDFs' }] : []), ...FMT[k]];
  const big = opts.length > 4, n = big ? 3 : 2;
  const cancel = { id: 'x', l: '✕', s: 'Cancelar', c: 1 };
  if (big) opts.splice(4, 0, cancel); else if (opts.length < 4) opts.push(cancel);
  let j = 0;
  $('#w-svg').innerHTML = `<div class="deck ${big ? 'n3' : ''}" style="--n:${n}">` + opts.map((o, i) =>
    `<button class="tile ${o.c ? 'k' : 't' + (j++ % 6)}" data-id="${o.id}" style="--d:${i * 45}ms"><span>${o.l}</span><small>${o.s}</small></button>`).join('') + '</div>';
  $('#w-cap').textContent = files.length === 1 ? files[0].name : `${files.length} arquivos selecionados`;
  $('#wheel').hidden = false;
  $('.tile').focus({ preventScroll: true });
}
const closeWheel = () => { $('#wheel').hidden = true; };
$('#wheel').addEventListener('click', (e) => {
  const t = e.target.closest('.tile');
  if (t && t.dataset.id !== 'x') run(t.dataset.id); else closeWheel();
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWheel(); });
$('#cube').innerHTML = Array.from({ length: 6 }, (_, f) =>
  `<div class="face f${f}">${Array.from({ length: 9 }, () => `<i class="c${(Math.random() * 6) | 0}"></i>`).join('')}</div>`).join('');

/* ---------- Executar ---------- */
async function run(id) {
  closeWheel(); job('Preparando…', 2);
  try {
    if (id === 'merge') await mergePdfs();
    else if (kind(files[0]) === 'pdf') for (let i = 0; i < files.length; i++) await toDoc(files[i], id, i, files.length);
    else for (let i = 0; i < files.length; i++) await toVideo(files[i], id, i, files.length);
    job('Pronto! O download começou.', 100, 'ok');
  } catch (e) { job('Erro: ' + e.message, 0, 'err'); }
}
async function mergePdfs(list = files) {
  const out = await PDFDocument.create();
  for (let i = 0; i < list.length; i++) {
    job(`Juntando ${i + 1} de ${list.length}: ${list[i].name}`, (i / list.length) * 100);
    const src = await PDFDocument.load(await list[i].arrayBuffer(), { ignoreEncryption: true });
    (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
  }
  save(new Blob([await out.save()], { type: 'application/pdf' }), 'unido.pdf');
}
async function extractRows(file, label) {
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    job(`${label}Lendo página ${n} de ${pdf.numPages}…`, (n / pdf.numPages) * 100);
    const tc = await (await pdf.getPage(n)).getTextContent();
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5];
      let r = rows.find((r) => Math.abs(r.y - y) < 3);
      if (!r) rows.push((r = { y, items: [] }));
      r.items.push({ x: it.transform[4], w: it.width, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    pages.push(rows.map((r) => {
      const cells = []; let end = -1e9;
      for (const it of r.items.sort((a, b) => a.x - b.x)) {
        if (cells.length && it.x - end < 8) cells[cells.length - 1] += (it.x - end > 1 ? ' ' : '') + it.s;
        else cells.push(it.s);
        end = it.x + it.w;
      }
      return cells.map((c) => c.trim());
    }));
  }
  return pages;
}
async function toDoc(file, fmt, i, total) {
  const pages = await extractRows(file, total > 1 ? `(${i + 1}/${total}) ` : '');
  if (!pages.some((p) => p.length)) throw new Error(`${file.name} não tem texto (PDF escaneado?).`);
  const name = baseName(file);
  if (fmt === 'docx') {
    const ch = [];
    pages.forEach((rows, k) => { if (k) ch.push(new Paragraph({ children: [new PageBreak()] })); rows.forEach((r) => ch.push(new Paragraph(r.join(' ')))); });
    save(await Packer.toBlob(new Document({ sections: [{ children: ch }] })), name + '.docx');
  } else if (fmt === 'ods') {
    const wb = XLSX.utils.book_new();
    pages.forEach((rows, k) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows.length ? rows : [['']]), 'Pág ' + (k + 1)));
    save(new Blob([XLSX.write(wb, { bookType: 'ods', type: 'array' })], { type: 'application/vnd.oasis.opendocument.spreadsheet' }), name + '.ods');
  } else {
    save(new Blob([pages.map((rows) => rows.map((r) => r.join(' ')).join('\n')).join('\n\n')], { type: 'text/plain;charset=utf-8' }), name + '.txt');
  }
}

/* ---------- Vídeo (ffmpeg.wasm) ---------- */
let ff = null, ffLabel = '';
async function getFF() {
  if (ff) return ff;
  ff = new FFmpeg();
  ff.on('progress', ({ progress }) => job(`${ffLabel}Convertendo… ${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, progress * 100));
  const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ff.load({ coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm') });
  return ff;
}
const H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-pix_fmt', 'yuv420p', '-c:a', 'aac'];
const ARGS = { mp4: H264, mov: H264, mkv: H264,
  avi: ['-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'libmp3lame'],
  webm: ['-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis'],
  gif: ['-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0'],
  wmv: ['-c:v', 'wmv2', '-c:a', 'wmav2'],
  mp3: ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'] };
async function toVideo(file, fmt, i, total) {
  ffLabel = total > 1 ? `(${i + 1}/${total}) ` : '';
  job('Carregando conversor (1ª vez baixa ~30 MB)…', 3);
  const f = await getFF();
  const inName = 'in' + (file.name.match(/\.[^.]+$/)?.[0] || '.mp4').toLowerCase(), outName = 'out.' + fmt;
  await f.writeFile(inName, await fetchFile(file));
  if ((await f.exec(['-i', inName, ...ARGS[fmt], outName])) !== 0) throw new Error(`Não consegui converter ${file.name}.`);
  const data = await f.readFile(outName);
  save(new Blob([data.buffer]), baseName(file) + '.' + fmt);
  await f.deleteFile(inName).catch(() => {}); await f.deleteFile(outName).catch(() => {});
}

/* ---------- Abas e quebra-cabeça ---------- */
let tab = 'convert', puz = [];
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  $('#v-convert').hidden = tab !== 'convert'; $('#v-merge').hidden = tab !== 'merge'; $('#v-pages').hidden = tab !== 'pages';
}));
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHAPE = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M0,0 H38 A13 13 0 1 0 62,0 H100 V38 A13 13 0 1 1 100,62 V100 H62 A13 13 0 1 1 38,100 H0 V62 A13 13 0 1 0 0,38 Z"/></svg>';
function renderPuzzle(win = false) {
  const cols = innerWidth < 480 ? 2 : 3, n = puz.length, total = Math.max(6, Math.ceil((n + 1) / cols) * cols);
  const pz = $('#puzzle'); pz.style.setProperty('--cols', cols); pz.style.setProperty('--kp', cols === 2 ? '9%' : '6%');
  let h = '';
  for (let i = 0; i < total; i++) {
    if (i < n) {
      const f = puz[i];
      h += `<div class="piece p${i % 6}${win ? ' win' : ''}" style="--d:${i * 60}ms">${SHAPE}<div class="pc"><b>${esc(f.name)}</b><small>${f.pages ? f.pages + ' pág · ' : ''}${mb(f.size)}</small>
        <div class="pb"><button data-a="l" data-i="${i}" aria-label="Mover para trás">‹</button><button data-a="rm" data-i="${i}" aria-label="Remover">✕</button><button data-a="r" data-i="${i}" aria-label="Mover para frente">›</button></div></div></div>`;
    } else h += `<label class="piece gap" for="pick2" aria-label="Adicionar PDF">${SHAPE}<span class="pc plus">+</span></label>`;
  }
  pz.innerHTML = h;
  const go = $('#m-go'); go.disabled = n < 2;
  go.textContent = n < 2 ? 'Adicione ao menos 2 PDFs' : `Juntar ${n} PDFs`;
}
function addPuzzle(list) {
  const ok = list.filter((f) => kind(f) === 'pdf');
  if (!ok.length) return job('Aqui só entram PDFs.', 0, 'err');
  $('#job').hidden = true; puz.push(...ok); renderPuzzle();
  ok.forEach((f) => f.arrayBuffer().then((b) => PDFDocument.load(b, { ignoreEncryption: true })).then((d) => { f.pages = d.getPageCount(); renderPuzzle(); }).catch(() => {}));
}
$('#pick2').addEventListener('change', (e) => { const l = [...e.target.files]; e.target.value = ''; addPuzzle(l); });
$('#puzzle').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +b.dataset.i, a = b.dataset.a;
  if (a === 'rm') puz.splice(i, 1);
  if (a === 'l' && i > 0) [puz[i - 1], puz[i]] = [puz[i], puz[i - 1]];
  if (a === 'r' && i < puz.length - 1) [puz[i + 1], puz[i]] = [puz[i], puz[i + 1]];
  renderPuzzle();
});
$('#m-clear').onclick = () => { puz = []; renderPuzzle(); };
$('#m-go').onclick = async () => {
  $('#m-go').disabled = true;
  try { await mergePdfs(puz); job('Quebra-cabeça montado! O download começou.', 100, 'ok'); renderPuzzle(true); }
  catch (e) { job('Erro ao juntar: ' + e.message, 0, 'err'); renderPuzzle(); }
};
matchMedia('(max-width:479px)').addEventListener('change', () => renderPuzzle());
renderPuzzle();

const pages = initPages({ $, job, save, esc, SHAPE });
