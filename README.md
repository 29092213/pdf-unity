# Oficina de Arquivos

Juntar PDFs (quantos quiser, com ordenação), PDF → DOCX/ODS/TXT aba Desmontar (dividir, extrair, girar, reordenar, PDF ↔ imagens, comprimir, destravar PDF com senha) e conversão de vídeo (DAV → MP4, MP4 → AVI/MKV/MOV/WebM/MP3).
Tudo roda no navegador: sem backend, sem limite de upload do Vercel.

## Rodar local
    npm install
    npm run dev

## Deploy no Vercel
1. Suba esta pasta para um repositório no GitHub.
2. No Vercel: Add New → Project → importe o repositório.
3. O Vercel detecta Vite sozinho (Build: `npm run build`, Output: `dist`). Clique em Deploy.

## Limites
- MP4 → DAV não é suportado (formato proprietário de DVR; só leitura).
- PDF → DOCX/ODS extrai texto, sem manter layout/imagens. PDFs escaneados precisam de OCR.
- Vídeos grandes dependem da memória do navegador.
