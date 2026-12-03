import { GitlabConfig, StudioProjectState, ZipAssetEntry } from '../types';
import { u8ToBase64 } from '../templates';
import { generateFullAndroidProject } from './androidProject';

function glHeaders(token: string) {
  return {
    'PRIVATE-TOKEN': token,
    'Content-Type': 'application/json',
  };
}

function normalizeHost(host: string): string {
  const clean = (host || 'https://gitlab.com').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

export async function verifyGitlabConnection(cfg: GitlabConfig): Promise<{
  ok: boolean;
  defaultBranch?: string;
  webUrl?: string;
  error?: string;
}> {
  const host = normalizeHost(cfg.host);
  const projectId = cfg.projectId.trim();
  const token = cfg.token.trim();

  if (!projectId || !token) {
    return { ok: false, error: 'Missing GitLab Project ID or Personal Access Token.' };
  }

  const res = await fetch(`${host}/api/v4/projects/${encodeURIComponent(projectId)}`, {
    headers: glHeaders(token),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    return { ok: false, error: errJson.message || errJson.error || `GitLab HTTP ${res.status}` };
  }

  const data = await res.json();
  return {
    ok: true,
    defaultBranch: data.default_branch || 'main',
    webUrl: data.web_url || `${host}/${projectId}`,
  };
}

export async function pushGitlabBuildCommit(
  gl: GitlabConfig,
  state: StudioProjectState,
  zipEntries: ZipAssetEntry[] | null,
  zipEntryHtml: string,
  onProgress: (pct: number, message: string) => void
): Promise<{ commitSha: string; branch: string; pipelineUrl: string; releasesUrl: string }> {
  const host = normalizeHost(gl.host);
  const projectId = gl.projectId.trim();
  const token = gl.token.trim();
  const apiBase = `${host}/api/v4/projects/${encodeURIComponent(projectId)}`;

  onProgress(10, 'Verifying GitLab project...');
  const projRes = await fetch(apiBase, { headers: glHeaders(token) });
  if (!projRes.ok) {
    const err = await projRes.json().catch(() => ({}));
    throw new Error(err.message || `GitLab check failed (${projRes.status})`);
  }
  const projInfo = await projRes.json();
  const branch = projInfo.default_branch || 'main';
  const webUrl = projInfo.web_url || `${host}/${projectId}`;

  onProgress(24, 'Generating Android Gradle project & .gitlab-ci.yml...');
  const { cfg, files } = await generateFullAndroidProject(state, zipEntries, zipEntryHtml);

  onProgress(46, 'Checking existing repository tree...');
  const existingPaths = new Set<string>();
  try {
    const treeRes = await fetch(`${apiBase}/repository/tree?recursive=true&per_page=100&ref=${encodeURIComponent(branch)}`, {
      headers: glHeaders(token),
    });
    if (treeRes.ok) {
      const treeList = (await treeRes.json()) as Array<{ path: string; type: string }>;
      for (const item of treeList) {
        if (item.type === 'blob') existingPaths.add(item.path);
      }
    }
  } catch {
    // empty repo or unreachable tree
  }

  const actions: Array<{ action: 'create' | 'update'; file_path: string; content: string; encoding: 'text' | 'base64' }> = [];

  for (const [path, content] of Object.entries(files.textFiles)) {
    actions.push({
      action: existingPaths.has(path) ? 'update' : 'create',
      file_path: path,
      content,
      encoding: 'text',
    });
  }

  for (const [path, bytes] of Object.entries(files.binaryFiles)) {
    actions.push({
      action: existingPaths.has(path) ? 'update' : 'create',
      file_path: path,
      content: u8ToBase64(bytes),
      encoding: 'base64',
    });
  }

  onProgress(76, `Pushing ${actions.length} files to GitLab CI/CD...`);
  const commitRes = await fetch(`${apiBase}/repository/commits`, {
    method: 'POST',
    headers: glHeaders(token),
    body: JSON.stringify({
      branch,
      commit_message: `build(${cfg.packageId}): ${cfg.appName} v${cfg.versionName} [${cfg.buildFormat}]`,
      actions,
    }),
  });

  if (!commitRes.ok) {
    const err = await commitRes.json().catch(() => ({}));
    throw new Error(
      typeof err.message === 'string'
        ? err.message
        : JSON.stringify(err.message || err || `GitLab commit failed (${commitRes.status})`)
    );
  }
  const commitData = await commitRes.json();

  onProgress(100, 'Build dispatched to GitLab CI/CD!');
  return {
    commitSha: commitData.id || '',
    branch,
    pipelineUrl: `${webUrl}/-/pipelines`,
    releasesUrl: `${webUrl}/-/jobs`,
  };
}

export async function fetchLatestGitlabPipeline(
  gl: GitlabConfig,
  commitSha?: string
): Promise<{
  id: number;
  status: string;
  web_url: string;
  sha: string;
} | null> {
  const host = normalizeHost(gl.host);
  const projectId = gl.projectId.trim();
  const token = gl.token.trim();
  if (!projectId || !token) return null;

  const shaQuery = commitSha ? `&sha=${encodeURIComponent(commitSha)}` : '';
  const res = await fetch(`${host}/api/v4/projects/${encodeURIComponent(projectId)}/pipelines?per_page=3${shaQuery}`, {
    headers: glHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const list = (await res.json()) as Array<{ id: number; status: string; web_url: string; sha: string }>;
  return list[0] || null;
}
