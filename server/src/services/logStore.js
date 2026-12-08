import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Concurrency-safe local JSON storage for user IP and downloaded resource logs.
 * Uses a serialized async write queue and atomic temp-file rename so concurrent downloads
 * never corrupt the JSON log file.
 */
export class JsonLogStore {
  /**
   * @param {string} filePath
   * @param {{ maxEntries?: number }} [options]
   */
  constructor(filePath, options = {}) {
    this.filePath = filePath;
    this.maxEntries = options.maxEntries ?? 5000;
    this.writeQueue = Promise.resolve();
  }

  /**
   * Ensures parent directory and initial JSON array file exist.
   */
  async ensureInitialized() {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    try {
      await fs.access(this.filePath);
    } catch {
      await fs.writeFile(this.filePath, '[]\n', 'utf8');
    }
  }

  /**
   * Reads all log entries safely from disk.
   * @returns {Promise<Array<Record<string, unknown>>>}
   */
  async readAll() {
    await this.ensureInitialized();
    const raw = await fs.readFile(this.filePath, 'utf8');
    if (!raw.trim()) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  /**
   * Appends a single download audit log entry atomically.
   * @param {Record<string, unknown>} entry
   */
  async append(entry) {
    const record = {
      logId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry,
    };

    const operation = this.writeQueue.then(async () => {
      const existing = await this.readAll();
      existing.unshift(record);
      if (existing.length > this.maxEntries) {
        existing.length = this.maxEntries;
      }

      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpPath, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
      await fs.rename(tmpPath, this.filePath);
      return record;
    });

    // Keep queue alive even if a single write fails
    this.writeQueue = operation.catch(() => {});
    return operation;
  }

  /**
   * Queries recent logs with optional IP or subject code filters.
   * @param {{ limit?: number, offset?: number, ip?: string, subjectCode?: string }} [query]
   */
  async query(query = {}) {
    const all = await this.readAll();
    const limit = Math.min(Math.max(Number(query.limit ?? 50), 1), 200);
    const offset = Math.max(Number(query.offset ?? 0), 0);

    let filtered = all;
    if (query.ip) {
      const ipNeedle = query.ip.trim().toLowerCase();
      filtered = filtered.filter((item) => String(item.ip ?? '').toLowerCase().includes(ipNeedle));
    }
    if (query.subjectCode) {
      const codeNeedle = query.subjectCode.trim().toUpperCase();
      filtered = filtered.filter((item) => String(item.subjectCode ?? '').toUpperCase() === codeNeedle);
    }

    const uniqueIps = new Set(all.map((item) => item.ip).filter(Boolean));
    const uniqueResources = new Set(all.map((item) => item.resourceId).filter(Boolean));

    return {
      total: filtered.length,
      totalAll: all.length,
      uniqueIps: uniqueIps.size,
      uniqueResources: uniqueResources.size,
      logs: filtered.slice(offset, offset + limit),
    };
  }
}
