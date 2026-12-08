import { parsePapersHtml } from './htmlParser.js';
import { sanitizeFilename } from '../utils/validation.js';

/**
 * Generates a realistic mock HTML table response matching `view1.php` for offline testing.
 * @param {string} subjectCode
 * @returns {string}
 */
function buildMockViewHtml(subjectCode) {
  const sampleRows = [
    {
      code: subjectCode,
      name: `${subjectCode} — Core Course Examination`,
      exam: 'EST',
      year: '2025',
      sem: 'ODD',
      id: `BvWzJtrUyZG9lY0UCS3208wtuREQMDOYpHV0oUTm1n2025ONieFEp1u28sfEST6CckS`,
    },
    {
      code: subjectCode,
      name: `${subjectCode} — Mid Semester Test`,
      exam: 'MST',
      year: '2024',
      sem: 'EVEN',
      id: `Xm9kQp2RtYv8nB3Z${subjectCode}2024MST01KpLq9wErTy`,
    },
    {
      code: subjectCode,
      name: `${subjectCode} — End Semester Examination`,
      exam: 'EST',
      year: '2024',
      sem: 'ODD',
      id: `Zn4vWd7HyBc6mF1X${subjectCode}2024EST02MnOp5qRsTu`,
    },
  ];

  const rowsHtml = sampleRows
    .map(
      (row, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${row.code}</td>
        <td>${row.name}</td>
        <td>${row.exam}</td>
        <td>${row.year}</td>
        <td>${row.sem}</td>
        <td><a href="http://172.31.19.78/qpapers/download.php?id=${row.id}" class="btn">Download</a></td>
      </tr>`
    )
    .join('\n');

  return `<!DOCTYPE html>
  <html>
    <body>
      <h3>Previous Year Question Papers (${subjectCode})</h3>
      <table border="1">
        <thead>
          <tr>
            <th>S.No</th>
            <th>Course Code</th>
            <th>Course Name</th>
            <th>Exam Type</th>
            <th>Year</th>
            <th>Semester</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </body>
  </html>`;
}

/**
 * Builds a minimal valid PDF buffer for offline mock download testing.
 * @param {string} resourceId
 * @returns {Buffer}
 */
function buildMockPdfBuffer(resourceId) {
  const text = `Thapar PYQ Mock Paper - ID: ${resourceId}`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${text.length + 44} >> stream
BT /F1 14 Tf 50 720 Td (${text}) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000340 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
410
%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

/**
 * Extracts filename from Content-Disposition header if present.
 * @param {string | null} header
 * @param {string} fallback
 * @returns {string}
 */
function parseFilenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return sanitizeFilename(decodeURIComponent(utf8Match[1]), fallback);
    } catch {
      return sanitizeFilename(utf8Match[1], fallback);
    }
  }
  const plainMatch = header.match(/filename="?([^";\r\n]+)"?/i);
  if (plainMatch?.[1]) {
    return sanitizeFilename(plainMatch[1], fallback);
  }
  return fallback;
}

/**
 * Executes a single POST request to `view1.php` with either form-urlencoded or JSON payload.
 * @param {string} url
 * @param {string} subjectCode
 * @param {'form' | 'json'} format
 * @param {number} timeoutMs
 */
async function postViewHtml(url, subjectCode, format, timeoutMs) {
  const isJson = format === 'json';
  const body = isJson
    ? JSON.stringify({ ccode: subjectCode })
    : new URLSearchParams({ ccode: subjectCode }).toString();

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': isJson
        ? 'application/json'
        : 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });

  const html = await response.text();
  return { status: response.status, ok: response.ok, html };
}

/**
 * Creates an upstream client bound to configuration.
 * @param {ReturnType<import('../config.js').loadConfig>} config
 */
export function createUpstreamClient(config) {
  const viewUrl = `${config.upstreamBaseUrl}/view1.php`;
  const downloadBase = `${config.upstreamBaseUrl}/download.php`;

  return {
    /**
     * Queries `view1.php` for a validated subject code and parses its HTML table.
     * @param {string} subjectCode
     */
    async fetchPapers(subjectCode) {
      if (config.useMockUpstream) {
        const mockHtml = buildMockViewHtml(subjectCode);
        const parsed = parsePapersHtml(mockHtml, {
          subjectCode,
          baseUrl: `${config.upstreamBaseUrl}/`,
        });
        return {
          ...parsed,
          upstreamStatus: 200,
          payloadFormatUsed: 'mock',
        };
      }

      const formatOrder =
        config.upstreamPayloadFormat === 'auto'
          ? ['form', 'json']
          : [config.upstreamPayloadFormat];

      let lastResult = null;
      let lastParsed = { headers: [], papers: [], hasTable: false };

      for (const fmt of formatOrder) {
        const result = await postViewHtml(
          viewUrl,
          subjectCode,
          fmt,
          config.upstreamTimeoutMs
        );
        lastResult = result;

        if (!result.ok) {
          continue;
        }

        const parsed = parsePapersHtml(result.html, {
          subjectCode,
          baseUrl: `${config.upstreamBaseUrl}/`,
        });
        lastParsed = parsed;

        if (parsed.papers.length > 0) {
          return {
            ...parsed,
            upstreamStatus: result.status,
            payloadFormatUsed: fmt,
          };
        }
      }

      if (lastResult && !lastResult.ok) {
        const err = new Error(`Upstream view1.php responded with HTTP ${lastResult.status}`);
        err.statusCode = 502;
        throw err;
      }

      return {
        ...lastParsed,
        upstreamStatus: lastResult?.status ?? 200,
        payloadFormatUsed: formatOrder[0],
      };
    },

    /**
     * Downloads a question paper file by validated `id` from `download.php?id=...`.
     * @param {string} resourceId
     * @param {string} [suggestedFilename]
     */
    async fetchDownload(resourceId, suggestedFilename) {
      const fallbackName = sanitizeFilename(suggestedFilename, `PYQ_${resourceId.slice(0, 12)}.pdf`);

      if (config.useMockUpstream) {
        const buffer = buildMockPdfBuffer(resourceId);
        return {
          buffer,
          contentType: 'application/pdf',
          filename: fallbackName,
          status: 200,
          bytes: buffer.byteLength,
        };
      }

      const targetUrl = `${downloadBase}?id=${encodeURIComponent(resourceId)}`;
      const response = await fetch(targetUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(Math.max(config.upstreamTimeoutMs, 20000)),
      });

      if (!response.ok) {
        const err = new Error(`Upstream download.php responded with HTTP ${response.status}`);
        err.statusCode = response.status === 404 ? 404 : 502;
        throw err;
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const filename = parseFilenameFromDisposition(
        response.headers.get('content-disposition'),
        fallbackName
      );

      return {
        buffer,
        contentType,
        filename,
        status: response.status,
        bytes: buffer.byteLength,
      };
    },
  };
}
