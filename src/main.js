import './style.css';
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
['dragover', 'dragenter'].forEach((ev) => window.addEventListener(ev, (e) => { e.preventDefault(); $('#drop').classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => window.addEventListener(ev, () => $('#drop').classList.remove('over')));
window.addEventListener('drop', (e) => { e.preventDefault(); addFiles([...e.dataTransfer.files]); });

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
async function mergePdfs() {
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    job(`Juntando ${i + 1} de ${files.length}: ${files[i].name}`, (i / files.length) * 100);
    const src = await PDFDocument.load(await files[i].arrayBuffer(), { ignoreEncryption: true });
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
