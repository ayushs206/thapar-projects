import * as cheerio from 'cheerio';
import { validateResourceId } from '../utils/validation.js';

const DEFAULT_BASE_URL = 'http://172.31.19.78/qpapers/';

/**
 * Extracts a validated `id` parameter from an anchor href or inline onclick handler.
 * @param {string} rawRef
 * @param {string} baseUrl
 * @returns {string | null}
 */
function extractIdFromRef(rawRef, baseUrl) {
  if (!rawRef || typeof rawRef !== 'string') {
    return null;
  }

  let candidateHref = rawRef.trim();

  // Support simple inline JS handlers like `window.location='download.php?id=...'` without fragile regexes
  if (!candidateHref.includes('download.php') && !candidateHref.includes('id=')) {
    return null;
  }

  const downloadIdx = candidateHref.indexOf('download.php');
  if (downloadIdx !== -1 && !candidateHref.startsWith('http') && !candidateHref.startsWith('/') && !candidateHref.startsWith('download.php')) {
    const rest = candidateHref.slice(downloadIdx);
    const quoteStop = rest.search(/['"\s)]/);
    candidateHref = quoteStop === -1 ? rest : rest.slice(0, quoteStop);
  }

  try {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const parsed = new URL(candidateHref, normalizedBase);
    const idParam = parsed.searchParams.get('id');
    if (!idParam) {
      return null;
    }
    const validation = validateResourceId(idParam);
    return validation.valid ? validation.value : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes whitespace in extracted HTML cell text.
 * @param {string} text
 * @returns {string}
 */
function cleanText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

const EXAM_TYPE_REGEX = /^(MST|EST|AUX|AUXILIARY|QUIZ|SESSIONAL|MID|END|MIDSEM|ENDSEM|SUPP|SUPPLEMENTARY|MAKEUP|REAPPEAR)$/i;

/**
 * Infers structured metadata from table headers + cell values for consistent UI rendering.
 * @param {string[]} headers
 * @param {string[]} cells
 * @param {string} fallbackCode
 */
function inferPaperMetadata(headers, cells, fallbackCode) {
  const metadata = {
    subjectCode: fallbackCode,
    courseName: '',
    examType: '',
    year: '',
    semester: '',
  };

  headers.forEach((header, idx) => {
    const h = header.toLowerCase();
    const val = cells[idx] ?? '';
    if (!val) return;

    if ((h.includes('code') || h.includes('ccode') || h.includes('sub')) && !h.includes('name')) {
      metadata.subjectCode = val;
    } else if (h.includes('name') || h.includes('title') || h.includes('subject') || h.includes('course')) {
      if (!metadata.courseName) metadata.courseName = val;
    } else if (h.includes('exam') || h.includes('type') || h.includes('test') || h.includes('mst') || h.includes('est')) {
      metadata.examType = val;
    } else if (h.includes('year') || h.includes('session')) {
      metadata.year = val;
    } else if (h.includes('sem')) {
      metadata.semester = val;
    }
  });

  // Fallback heuristics when table has no descriptive headers (e.g. view1.php banner-only th)
  if (!metadata.year) {
    const yearCell = cells.find((c) => /^(19|20)\d{2}(-\d{2,4})?$/.test(c));
    if (yearCell) metadata.year = yearCell;
  }

  if (!metadata.examType) {
    const examCell = cells.find((c) => EXAM_TYPE_REGEX.test(c));
    if (examCell) metadata.examType = examCell.toUpperCase();
  }

  if (!metadata.semester) {
    const semCell = cells.find((c) => /^(E|O|EVEN|ODD)$/i.test(c));
    if (semCell) {
      const upper = semCell.toUpperCase();
      metadata.semester = upper === 'E' ? 'Even Sem' : upper === 'O' ? 'Odd Sem' : upper;
    }
  }

  if (!metadata.courseName) {
    const nameCell = cells.find(
      (c) =>
        c &&
        !/^download$/i.test(c) &&
        c.toUpperCase() !== metadata.subjectCode.toUpperCase() &&
        c !== metadata.year &&
        !EXAM_TYPE_REGEX.test(c) &&
        !/^(E|O|EVEN|ODD|\d+)$/i.test(c)
    );
    if (nameCell) metadata.courseName = nameCell;
  }

  return metadata;
}

/**
 * Parses the HTML returned by `view1.php` into structured question paper entries.
 * @param {string} html
 * @param {{ subjectCode?: string, baseUrl?: string }} [options]
 */
export function parsePapersHtml(html, options = {}) {
  if (typeof html !== 'string' || !html.trim()) {
    return { headers: [], papers: [], hasTable: false };
  }

  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const fallbackCode = options.subjectCode ?? '';
  const $ = cheerio.load(html);

  const tables = $('table');
  const hasTable = tables.length > 0;
  const papers = [];
  const seenIds = new Set();
  let primaryHeaders = [];

  tables.each((_, tableEl) => {
    const $table = $(tableEl);
    // Skip outer layout tables that wrap inner data tables
    if ($table.find('table').length > 0) {
      return;
    }

    const headers = [];
    const $theadThs = $table.find('thead tr').first().find('th, td');
    if ($theadThs.length > 1) {
      $theadThs.each((__, cell) => headers.push(cleanText($(cell).text())));
    } else {
      $table.find('tr').each((__, rowEl) => {
        if (headers.length > 0) return;
        const $ths = $(rowEl).find('th');
        if ($ths.length > 1) {
          $ths.each((___, cell) => headers.push(cleanText($(cell).text())));
        }
      });
    }

    if (primaryHeaders.length === 0 && headers.length > 0) {
      primaryHeaders = headers;
    }

    $table.find('tr').each((__, rowEl) => {
      const $row = $(rowEl);
      const $cells = $row.find('td');
      if ($cells.length === 0) {
        return;
      }

      const cellTexts = [];
      $cells.each((___, cellEl) => {
        cellTexts.push(cleanText($(cellEl).text()));
      });

      // Find any link or button with download.php?id=...
      const candidates = [];
      $row.find('a[href]').each((___, linkEl) => {
        const $link = $(linkEl);
        candidates.push({
          ref: $link.attr('href') ?? '',
          text: cleanText($link.text()),
        });
      });

      $row.find('[onclick], [data-href]').each((___, btnEl) => {
        const $btn = $(btnEl);
        const ref = $btn.attr('data-href') ?? $btn.attr('onclick') ?? '';
        candidates.push({
          ref,
          text: cleanText($btn.text()),
        });
      });

      for (const candidate of candidates) {
        const resourceId = extractIdFromRef(candidate.ref, baseUrl);
        if (!resourceId || seenIds.has(resourceId)) {
          continue;
        }
        seenIds.add(resourceId);

        const activeHeaders = headers.length > 0
          ? headers
          : cellTexts.map((__, idx) => `Column ${idx + 1}`);

        if (primaryHeaders.length === 0) {
          primaryHeaders = activeHeaders;
        }

        const inferred = inferPaperMetadata(activeHeaders, cellTexts, fallbackCode);
        const nonEmptyCells = cellTexts.filter(
          (text) => text && !/^download$/i.test(text)
        );
        const title =
          inferred.courseName ||
          nonEmptyCells.slice(0, 3).join(' · ') ||
          `${inferred.subjectCode || 'Question Paper'} (${resourceId.slice(0, 8)})`;

        papers.push({
          id: resourceId,
          subjectCode: inferred.subjectCode || fallbackCode,
          title,
          courseName: inferred.courseName,
          examType: inferred.examType,
          year: inferred.year,
          semester: inferred.semester,
          linkText: candidate.text || 'Download',
          cells: cellTexts,
          headers: activeHeaders,
        });
      }
    });
  });

  // Fallback scan if links appear outside standard tables
  if (papers.length === 0) {
    $('a[href]').each((_, linkEl) => {
      const $link = $(linkEl);
      const resourceId = extractIdFromRef($link.attr('href') ?? '', baseUrl);
      if (!resourceId || seenIds.has(resourceId)) {
        return;
      }
      seenIds.add(resourceId);

      const linkText = cleanText($link.text()) || 'Download';
      papers.push({
        id: resourceId,
        subjectCode: fallbackCode,
        title: linkText !== 'Download' ? linkText : `${fallbackCode || 'PYQ'} Paper`,
        courseName: '',
        examType: '',
        year: '',
        semester: '',
        linkText,
        cells: [fallbackCode, linkText].filter(Boolean),
        headers: ['Subject Code', 'Resource'],
      });
    });
  }

  return {
    headers: primaryHeaders,
    papers,
    hasTable,
  };
}
