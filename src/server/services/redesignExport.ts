import type { ExamSpec } from './redesignSchema.ts';

/**
 * Dependency-free server-side export renderers for an exam redesign.
 *
 * All text is plain (never HTML) and escaped, so model-provided content cannot
 * inject markup. PDF uses the built-in Helvetica font; DOCX is a minimal but
 * valid Office Open XML package (ZIP "store" + document.xml).
 */

const PAGE_W = 595; // A4 width in points
const PAGE_H = 842; // A4 height in points
const MARGIN = 56;
const TOP = PAGE_H - MARGIN;
const BOTTOM = MARGIN;

function escapePdfText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7e]/g, '?');
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function metaLine(spec: ExamSpec): string {
  const parts: string[] = [];
  if (spec.header.institution) parts.push(spec.header.institution);
  if (spec.header.examName) parts.push(spec.header.examName);
  if (spec.header.term) parts.push(`Term: ${spec.header.term}`);
  if (spec.header.year) parts.push(`Year: ${spec.header.year}`);
  if (spec.subject) parts.push(`Subject: ${spec.subject}`);
  if (spec.grade) parts.push(`Grade: ${spec.grade}`);
  if (spec.durationMinutes) parts.push(`Time: ${spec.durationMinutes} minutes`);
  parts.push(`Total marks: ${spec.totalMarks}`);
  return parts.join('  ·  ');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

type PdfOp =
  | { kind: 'text'; text: string; size: number; bold: boolean; indent: number }
  | { kind: 'line' }
  | { kind: 'space'; height: number }
  | { kind: 'pagebreak' };

function buildPdfOps(spec: ExamSpec): PdfOp[] {
  const ops: PdfOp[] = [];
  const pushText = (text: string, size = 11, bold = false, indent = 0) => {
    const maxChars = Math.max(8, Math.floor((PAGE_W - MARGIN * 2 - indent) / (size * 0.5)));
    for (const line of wrapText(text, maxChars)) {
      ops.push({ kind: 'text', text: line, size, bold, indent });
    }
  };

  pushText(spec.title, 16, true);
  pushText(metaLine(spec), 9);
  if (spec.header.candidateName || spec.header.candidateNumber) {
    const fields: string[] = [];
    if (spec.header.candidateName) fields.push('Name: __________________________');
    if (spec.header.candidateNumber) fields.push('No: ______________');
    pushText(fields.join('    '), 9);
  }
  ops.push({ kind: 'line' });

  if (spec.instructions.length > 0) {
    pushText('Instructions', 11, true);
    for (const item of spec.instructions) pushText(`• ${item}`, 10, false, 2);
  }

  spec.sections.forEach((section, idx) => {
    if (spec.pageBreaks.beforeSections && idx > 0) ops.push({ kind: 'pagebreak' });
    pushText(`${section.number}. ${section.title}  [${section.marks}]`, 12, true);
    if (section.instructions) pushText(section.instructions, 9);
    for (const q of section.questions) {
      pushText(`${q.number}. ${q.text}  [${q.marks}]`, 10);
      if (q.answerLines > 0) {
        for (let i = 0; i < Math.min(q.answerLines, 14); i += 1) ops.push({ kind: 'line' });
      } else {
        ops.push({ kind: 'space', height: Math.min(q.answerSpaceMm, 80) * 2.8346 });
      }
      ops.push({ kind: 'space', height: 6 });
    }
  });

  return ops;
}

function opHeight(op: PdfOp): number {
  if (op.kind === 'text') return op.size * 1.4;
  if (op.kind === 'line') return 18;
  if (op.kind === 'space') return op.height;
  return 0;
}

function paginate(ops: PdfOp[]): PdfOp[][] {
  const pages: PdfOp[][] = [[]];
  let y = TOP;
  for (const op of ops) {
    if (op.kind === 'pagebreak') {
      pages.push([]);
      y = TOP;
      continue;
    }
    const h = opHeight(op);
    if (y - h < BOTTOM && pages[pages.length - 1].length > 0) {
      pages.push([]);
      y = TOP;
    }
    pages[pages.length - 1].push(op);
    y -= h;
  }
  return pages;
}

function renderPdfPage(ops: PdfOp[]): string {
  let y = TOP;
  let out = '';
  for (const op of ops) {
    if (op.kind === 'text') {
      out += `BT /F${op.bold ? 2 : 1} ${op.size} Tf ${MARGIN + op.indent} ${y.toFixed(2)} Tm (${escapePdfText(
        op.text
      )}) Tj ET\n`;
      y -= op.size * 1.4;
    } else if (op.kind === 'line') {
      y -= 18;
      const ly = (y + 4).toFixed(2);
      out += `0.7 w ${MARGIN} ${ly} m ${PAGE_W - MARGIN} ${ly} l S\n`;
    } else if (op.kind === 'space') {
      y -= op.height;
    }
  }
  return out;
}

function buildPdf(pageStreams: string[]): Buffer {
  const n = pageStreams.length;
  const firstPageObj = 3;
  const font1Obj = firstPageObj + n * 2;
  const font2Obj = font1Obj + 1;
  const maxId = font2Obj;

  const objects: Record<number, string> = {};
  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  const kids = Array.from({ length: n }, (_, i) => `${firstPageObj + i * 2} 0 R`).join(' ');
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`;

  for (let i = 0; i < n; i += 1) {
    const pageObj = firstPageObj + i * 2;
    const contentObj = pageObj + 1;
    const stream = pageStreams[i];
    objects[pageObj] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 ${font1Obj} 0 R /F2 ${font2Obj} 0 R >> >> ` +
      `/Contents ${contentObj} 0 R >>`;
    objects[contentObj] = `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}endstream`;
  }
  objects[font1Obj] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  objects[font2Obj] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: Record<number, number> = {};
  for (let id = 1; id <= maxId; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, 'ascii');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

/** Render the exam spec to a print-ready A4 PDF buffer. */
export function renderExamPdf(spec: ExamSpec): Buffer {
  const pages = paginate(buildPdfOps(spec)).map(renderPdfPage);
  return buildPdf(pages.length > 0 ? pages : ['']);
}

// ─── Minimal DOCX (Office Open XML) ──────────────────────────────────────────

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n >>> 0, 0);
  return b;
}

function u32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b;
}

/** Build an uncompressed (store) ZIP archive from in-memory files. */
function zipStore(files: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const crc = crc32(file.data);
    const size = file.data.length;

    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(size),
      u32(size),
      u16(nameBuf.length),
      u16(0),
      nameBuf,
      file.data,
    ]);
    localParts.push(local);

    const central = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(size),
      u32(size),
      u16(nameBuf.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBuf,
    ]);
    centralParts.push(central);
    offset += local.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ]);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function docxRun(text: string, opts: { bold?: boolean; size?: number; italics?: boolean } = {}): string {
  const rpr: string[] = [];
  if (opts.bold) rpr.push('<w:b/>');
  if (opts.italics) rpr.push('<w:i/>');
  if (opts.size) rpr.push(`<w:sz w:val="${Math.round(opts.size * 2)}"/>`);
  const rprXml = rpr.length > 0 ? `<w:rPr>${rpr.join('')}</w:rPr>` : '';
  return `<w:r>${rprXml}<w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
}

function docxParagraph(runs: string, opts: { border?: boolean } = {}): string {
  const ppr = opts.border
    ? '<w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr>'
    : '';
  return `<w:p>${ppr}${runs}</w:p>`;
}

/** Render the exam spec to a Word (.docx) buffer. */
export async function renderExamDocx(spec: ExamSpec): Promise<Buffer> {
  const body: string[] = [];

  body.push(docxParagraph(docxRun(spec.title, { bold: true, size: 16 })));
  body.push(docxParagraph(docxRun(metaLine(spec), { size: 9 })));
  if (spec.header.candidateName || spec.header.candidateNumber) {
    const fields: string[] = [];
    if (spec.header.candidateName) fields.push('Name: __________________________');
    if (spec.header.candidateNumber) fields.push('No: ______________');
    body.push(docxParagraph(docxRun(fields.join('    '), { size: 9 })));
  }

  if (spec.instructions.length > 0) {
    body.push(docxParagraph(docxRun('Instructions', { bold: true, size: 11 })));
    for (const item of spec.instructions) {
      body.push(docxParagraph(docxRun(`• ${item}`, { size: 10 })));
    }
  }

  for (const section of spec.sections) {
    body.push(
      docxParagraph(docxRun(`${section.number}. ${section.title}  [${section.marks}]`, { bold: true, size: 12 }))
    );
    if (section.instructions) {
      body.push(docxParagraph(docxRun(section.instructions, { italics: true, size: 9 })));
    }
    for (const q of section.questions) {
      body.push(docxParagraph(docxRun(`${q.number}. ${q.text}  [${q.marks}]`, { size: 10 })));
      if (q.answerLines > 0) {
        for (let i = 0; i < q.answerLines; i += 1) {
          body.push(docxParagraph('', { border: true }));
        }
      } else {
        body.push(docxParagraph(''));
      }
    }
  }

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>` +
    body.join('') +
    `<w:sectPr/></w:body></w:document>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;

  const rels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  return zipStore([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rels, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
  ]);
}