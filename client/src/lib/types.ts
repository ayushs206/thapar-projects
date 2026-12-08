export interface PaperEntry {
  id: string;
  subjectCode: string;
  title: string;
  courseName: string;
  examType: string;
  year: string;
  semester: string;
  linkText: string;
  cells: string[];
  headers: string[];
}

export interface PapersResponse {
  subjectCode: string;
  count: number;
  hasTable: boolean;
  headers: string[];
  papers: PaperEntry[];
}

export interface DownloadLogEntry {
  logId: string;
  timestamp: string;
  ip: string;
  userAgent: string;
  subjectCode: string;
  resourceId: string;
  resourceTitle: string;
  filename?: string;
  status: "success" | "failed";
  httpStatus?: number;
  contentType?: string;
  bytes?: number;
  error?: string;
}

export interface LogsResponse {
  total: number;
  totalAll: number;
  uniqueIps: number;
  uniqueResources: number;
  logs: DownloadLogEntry[];
}

export interface HealthResponse {
  status: string;
  service: string;
  mode: "live" | "mock";
  upstreamConfigured: boolean;
  timestamp: string;
}

export interface AdminLoginResponse {
  tokenType: "Bearer";
  token: string;
  expiresIn: number;
  expiresAt: string;
}
