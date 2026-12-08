import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { parsePapersHtml } from '../src/services/htmlParser.js';
import { validateResourceId, validateSubjectCode } from '../src/utils/validation.js';

describe('validation (ReDoS & injection protection)', () => {
  it('accepts and normalizes valid Thapar subject codes', () => {
    const res = validateSubjectCode('  ucs303 ');
    assert.equal(res.valid, true);
    assert.equal(res.value, 'UCS303');
  });

  it('rejects ReDoS / regex attack payloads immediately', () => {
    const evilInputs = [
      '^(a+)+$',
      '(.*)*',
      'UCS303|UTA003',
      'UCS303.*',
      '[a-z]+',
      'a'.repeat(10000),
      'UCS303\u0000',
      '<script>alert(1)</script>',
      '../etc/passwd',
      12345,
      '',
    ];

    for (const input of evilInputs) {
      const start = performance.now();
      const res = validateSubjectCode(input);
      const elapsed = performance.now() - start;
      assert.equal(res.valid, false, `Expected rejection for ${String(input).slice(0, 30)}`);
      assert.ok(elapsed < 5, `Validation took too long (${elapsed}ms)`);
    }
  });

  it('validates download resource IDs strictly', () => {
    assert.equal(
      validateResourceId('BvWzJtrUyZG9lY0UCS3208wtuREQMDOYpHV0oUTm1n2025ONieFEp1u28sfEST6CckS').valid,
      true
    );
    assert.equal(validateResourceId('../../secret').valid, false);
    assert.equal(validateResourceId('abc&url=http://evil.com').valid, false);
    assert.equal(validateResourceId('x').valid, false);
  });
});

describe('htmlParser', () => {
  it('extracts table rows, headers, and download IDs from view1.php HTML', () => {
    const sampleHtml = `
      <html><body>
        <table>
          <thead>
            <tr><th>Course Code</th><th>Title</th><th>Exam</th><th>Year</th><th>Download</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>UCS303</td>
              <td>Operating Systems</td>
              <td>EST</td>
              <td>2025</td>
              <td><a href="http://172.31.19.78/qpapers/download.php?id=BvWzJtrUyZG9lY0UCS3208wtuREQMDOYpHV0oUTm1n2025ONieFEp1u28sfEST6CckS">Download PDF</a></td>
            </tr>
            <tr>
              <td>UCS303</td>
              <td>Operating Systems</td>
              <td>MST</td>
              <td>2024</td>
              <td><a href="download.php?id=AbCdEf123456_Test-Id=">Get Paper</a></td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;

    const parsed = parsePapersHtml(sampleHtml, { subjectCode: 'UCS303' });
    assert.equal(parsed.hasTable, true);
    assert.equal(parsed.papers.length, 2);
    assert.equal(
      parsed.papers[0].id,
      'BvWzJtrUyZG9lY0UCS3208wtuREQMDOYpHV0oUTm1n2025ONieFEp1u28sfEST6CckS'
    );
    assert.equal(parsed.papers[0].examType, 'EST');
    assert.equal(parsed.papers[0].year, '2025');
    assert.equal(parsed.papers[1].id, 'AbCdEf123456_Test-Id=');
  });
});

describe('Express API endpoints & JSON IP logging', () => {
  let tmpDir;
  let logFile;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'intratunnel-test-'));
    logFile = path.join(tmpDir, 'logs.json');
    const { app, logStore } = createApp({
      LOG_FILE_PATH: logFile,
      USE_MOCK_UPSTREAM: 'true',
      ALLOWED_ORIGINS: 'http://localhost:3000',
    });
    await logStore.ensureInitialized();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('POST /api/papers returns parsed entries for valid subject code and blocks regex attacks', async () => {
    const okRes = await fetch(`${baseUrl}/api/papers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjectCode: 'ucs303' }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.subjectCode, 'UCS303');
    assert.ok(data.papers.length >= 1);

    const badRes = await fetch(`${baseUrl}/api/papers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subjectCode: '^(a+)+$' }),
    });
    assert.equal(badRes.status, 400);
    const badData = await badRes.json();
    assert.equal(badData.code, 'INVALID_SUBJECT_CODE');
  });

  it('GET /api/download streams paper and logs client IP + resource to local JSON', async () => {
    const resourceId = 'BvWzJtrUyZG9lY0UCS3208wtuREQMDOYpHV0oUTm1n2025ONieFEp1u28sfEST6CckS';
    const res = await fetch(
      `${baseUrl}/api/download?id=${encodeURIComponent(resourceId)}&code=UCS303&title=OS_EST_2025`,
      {
        headers: {
          'CF-Connecting-IP': '203.0.113.42',
          'User-Agent': 'IntratunnelTest/1.0',
        },
      }
    );

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    const body = Buffer.from(await res.arrayBuffer());
    assert.ok(body.toString('utf8').startsWith('%PDF-1.4'));

    const logsRaw = await fs.readFile(logFile, 'utf8');
    const logs = JSON.parse(logsRaw);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].ip, '203.0.113.42');
    assert.equal(logs[0].resourceId, resourceId);
    assert.equal(logs[0].subjectCode, 'UCS303');
    assert.equal(logs[0].status, 'success');

    const logsApi = await fetch(`${baseUrl}/api/logs`);
    assert.equal(logsApi.status, 200);
    const logsJson = await logsApi.json();
    assert.equal(logsJson.total, 1);
    assert.equal(logsJson.uniqueIps, 1);
  });
});
