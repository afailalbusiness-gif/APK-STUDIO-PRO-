import { GithubConfig, GithubReleaseItem, StudioProjectState, ZipAssetEntry } from '../types';
import { u8ToBase64 } from '../templates';
import { generateFullAndroidProject } from './androidProject';

function ghHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

export async function verifyGithubConnection(cfg: GithubConfig): Promise<{
  ok: boolean;
  defaultBranch?: string;
  scopes?: string[];
  error?: string;
}> {
  const user = cfg.user.trim();
  const repo = cfg.repo.trim();
  const token = cfg.token.trim();

  if (!user || !repo || !token) {
    return { ok: false, error: 'Missing GitHub username, repository, or token.' };
  }

  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}`, {
    headers: ghHeaders(token),
  });

  const scopeHeader = res.headers.get('X-OAuth-Scopes') || '';
  const scopes = scopeHeader
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    return { ok: false, error: errJson.message || `GitHub HTTP ${res.status}` };
  }

  if (scopeHeader && (!scopes.includes('repo') || !scopes.includes('workflow'))) {
    return { ok: false, scopes, error: 'SCOPE_MISSING' };
  }

  const data = await res.json();
  return { ok: true, defaultBranch: data.default_branch || 'main', scopes };
}

export async function pushAtomicBuildCommit(
  gh: GithubConfig,
  state: StudioProjectState,
  zipEntries: ZipAssetEntry[] | null,
  zipEntryHtml: string,
  onProgress: (pct: number, message: string) => void
): Promise<{ commitSha: string; branch: string; workflowUrl: string; actionsUrl: string; releaseTag: string }> {
  const user = gh.user.trim();
  const repo = gh.repo.trim();
  const token = gh.token.trim();
  const baseUrl = `https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}`;

  onProgress(10, 'Verifying repository...');
  const repoRes = await fetch(baseUrl, { headers: ghHeaders(token) });
  if (!repoRes.ok) {
    const err = await repoRes.json().catch(() => ({}));
    throw new Error(err.message || `Repository check failed (${repoRes.status})`);
  }
  const repoInfo = await repoRes.json();
  const branch = repoInfo.default_branch || 'main';

  onProgress(22, 'Generating Android Gradle project & icons...');
  const { cfg, files } = await generateFullAndroidProject(state, zipEntries, zipEntryHtml);

  // Get branch ref (handles both 404 and 409 empty repository responses automatically)
  let baseCommitSha: string | null = null;
  let baseTreeSha: string | null = null;
  const refRes = await fetch(`${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}`, {
    headers: ghHeaders(token),
  });
  if (refRes.ok) {
    const refData = await refRes.json();
    baseCommitSha = refData.object.sha;
    const commitRes = await fetch(`${baseUrl}/git/commits/${baseCommitSha}`, {
      headers: ghHeaders(token),
    });
    if (commitRes.ok) {
      const cData = await commitRes.json();
      baseTreeSha = cData.tree.sha;
    }
  } else if (refRes.status === 404 || refRes.status === 409) {
    onProgress(32, 'Empty repository detected — auto-initializing README.md...');
    const initRes = await fetch(`${baseUrl}/contents/README.md`, {
      method: 'PUT',
      headers: ghHeaders(token),
      body: JSON.stringify({
        message: 'chore: initialize APK Studio Pro v27 repository',
        content: u8ToBase64(new TextEncoder().encode('# APK Studio Pro v27 Cloud Builder\n')),
        branch,
      }),
    });
    if (!initRes.ok) {
      const initErr = await initRes.json().catch(() => ({}));
      throw new Error(initErr.message || `Could not initialize empty repository (HTTP ${initRes.status}).`);
    }
    const initData = await initRes.json();
    baseCommitSha = initData.commit?.sha || null;
    baseTreeSha = initData.commit?.tree?.sha || null;
    if (!baseCommitSha) {
      const retryRef = await fetch(`${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}`, {
        headers: ghHeaders(token),
      });
      if (retryRef.ok) {
        const rd = await retryRef.json();
        baseCommitSha = rd.object.sha;
      }
    }
  } else {
    throw new Error(`GitHub branch check failed (HTTP ${refRes.status})`);
  }

  onProgress(45, 'Uploading blobs to GitHub...');
  const treeItems: Array<{ path: string; mode: string; type: string; sha: string }> = [];

  const binaryEntries = Object.entries(files.binaryFiles);
  for (let i = 0; i < binaryEntries.length; i++) {
    const [path, bytes] = binaryEntries[i];
    const bRes = await fetch(`${baseUrl}/git/blobs`, {
      method: 'POST',
      headers: ghHeaders(token),
      body: JSON.stringify({
        content: u8ToBase64(bytes),
        encoding: 'base64',
      }),
    });
    if (!bRes.ok) throw new Error(`Failed uploading ${path}`);
    const bData = await bRes.json();
    treeItems.push({ path, mode: '100644', type: 'blob', sha: bData.sha });
    onProgress(45 + Math.round(((i + 1) / Math.max(1, binaryEntries.length)) * 25), `Uploading assets (${i + 1}/${binaryEntries.length})...`);
  }

  const textTreeEntries: Array<{ path: string; mode: string; type: string; content?: string; sha?: string }> = [...treeItems];
  for (const [path, content] of Object.entries(files.textFiles)) {
    if (content.length > 100000) {
      const bRes = await fetch(`${baseUrl}/git/blobs`, {
        method: 'POST',
        headers: ghHeaders(token),
        body: JSON.stringify({
          content: u8ToBase64(new TextEncoder().encode(content)),
          encoding: 'base64',
        }),
      });
      if (!bRes.ok) throw new Error(`Failed uploading ${path}`);
      const bData = await bRes.json();
      textTreeEntries.push({ path, mode: '100644', type: 'blob', sha: bData.sha });
    } else {
      textTreeEntries.push({ path, mode: '100644', type: 'blob', content });
    }
  }

  onProgress(78, 'Creating atomic Git tree...');
  const treeRes = await fetch(`${baseUrl}/git/trees`, {
    method: 'POST',
    headers: ghHeaders(token),
    body: JSON.stringify({
      base_tree: baseTreeSha || undefined,
      tree: textTreeEntries,
    }),
  });
  if (!treeRes.ok) {
    const err = await treeRes.json().catch(() => ({}));
    throw new Error(err.message || 'Failed creating Git tree');
  }
  const treeData = await treeRes.json();

  onProgress(88, 'Creating build commit...');
  const newCommitRes = await fetch(`${baseUrl}/git/commits`, {
    method: 'POST',
    headers: ghHeaders(token),
    body: JSON.stringify({
      message: `build(${cfg.packageId}): ${cfg.appName} v${cfg.versionName} [${cfg.buildFormat}]`,
      tree: treeData.sha,
      parents: baseCommitSha ? [baseCommitSha] : [],
    }),
  });
  if (!newCommitRes.ok) {
    const err = await newCommitRes.json().catch(() => ({}));
    throw new Error(err.message || 'Failed creating commit');
  }
  const newCommitData = await newCommitRes.json();

  onProgress(95, 'Updating branch & triggering GitHub Actions...');
  const patchRefRes = await fetch(`${baseUrl}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    headers: ghHeaders(token),
    body: JSON.stringify({ sha: newCommitData.sha, force: true }),
  });
  if (!patchRefRes.ok) {
    const err = await patchRefRes.json().catch(() => ({}));
    throw new Error(err.message || 'Failed updating branch reference');
  }

  onProgress(100, 'Build dispatched to GitHub Actions!');
  return {
    commitSha: newCommitData.sha,
    branch,
    workflowUrl: `https://github.com/${user}/${repo}/actions`,
    actionsUrl: `https://github.com/${user}/${repo}/releases`,
    releaseTag: `v${cfg.versionName}-${cfg.versionCode}-${cfg.appId.slice(-6)}`,
  };
}

export async function listGithubReleases(gh: GithubConfig): Promise<GithubReleaseItem[]> {
  const user = gh.user.trim();
  const repo = gh.repo.trim();
  const token = gh.token.trim();
  if (!user || !repo || !token) return [];

  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}/releases?per_page=20`, {
    headers: ghHeaders(token),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `GitHub HTTP ${res.status}`);
  }
  const list = (await res.json()) as GithubReleaseItem[];
  return list.map((rel) => {
    const match = /<!--APKSTUDIO_META:([\s\S]*?)-->/.exec(rel.body || '');
    if (match) {
      try {
        rel.meta = JSON.parse(match[1]);
      } catch {
        // ignore invalid metadata comment
      }
    }
    return rel;
  });
}

export async function fetchLatestWorkflowRun(
  gh: GithubConfig,
  commitSha?: string
): Promise<{
  id: number;
  head_sha: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  updated_at: string;
} | null> {
  const user = gh.user.trim();
  const repo = gh.repo.trim();
  const token = gh.token.trim();
  if (!user || !repo || !token) return null;

  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}/actions/runs?per_page=5`,
    { headers: ghHeaders(token), cache: 'no-store' }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const runs = (data.workflow_runs || []) as Array<{
    id: number;
    head_sha: string;
    status: string;
    conclusion: string | null;
    html_url: string;
    updated_at: string;
  }>;
  const run = commitSha ? runs.find((r) => r.head_sha === commitSha) : runs[0];
  if (!run) return null;
  return {
    id: run.id,
    head_sha: run.head_sha,
    status: run.status,
    conclusion: run.conclusion,
    html_url: run.html_url,
    updated_at: run.updated_at,
  };
}

export async function fetchLatestReleaseAsset(
  gh: GithubConfig,
  expectedTag?: string
): Promise<{ assetName: string; downloadUrl: string; releaseUrl: string } | null> {
  const rels = await listGithubReleases(gh).catch(() => []);
  if (!rels.length) return null;
  const rel = (expectedTag ? rels.find((r) => r.tag_name === expectedTag) : null) || rels[0];
  const asset = rel.assets?.find((a) => a.name.endsWith('.apk') || a.name.endsWith('.aab'));
  if (!asset) return null;
  return {
    assetName: asset.name,
    downloadUrl: asset.browser_download_url,
    releaseUrl: rel.html_url,
  };
}

export interface GithubWorkflowRunSummary {
  id: number;
  name: string;
  display_title?: string;
  head_sha: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
}

export async function listGithubWorkflowRuns(
  gh: GithubConfig,
  perPage = 15
): Promise<GithubWorkflowRunSummary[]> {
  const user = gh.user.trim();
  const repo = gh.repo.trim();
  const token = gh.token.trim();
  if (!user || !repo || !token) return [];

  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}/actions/runs?per_page=${perPage}`,
    { headers: ghHeaders(token), cache: 'no-store' }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const runs = (data.workflow_runs || []) as GithubWorkflowRunSummary[];
  return runs.map((r) => ({
    id: r.id,
    name: r.name || r.display_title || 'Android Build',
    display_title: r.display_title,
    head_sha: r.head_sha,
    status: (r.status === 'queued' || r.status === 'in_progress' ? r.status : 'completed') as
      | 'queued'
      | 'in_progress'
      | 'completed',
    conclusion: r.conclusion ?? null,
    html_url: r.html_url,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export async function fetchWorkflowRunErrorSummary(gh: GithubConfig, runId: number): Promise<string> {
  const user = gh.user.trim();
  const repo = gh.repo.trim();
  const token = gh.token.trim();
  if (!user || !repo || !token || !runId) return '';

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(user)}/${encodeURIComponent(repo)}/actions/runs/${runId}/jobs`,
      { headers: ghHeaders(token), cache: 'no-store' }
    );
    if (!res.ok) return `GitHub Run #${runId} (HTTP ${res.status})`;
    const data = await res.json();
    const jobs = (data.jobs || []) as Array<{
      name: string;
      conclusion: string | null;
      steps?: Array<{ name: string; conclusion: string | null; number: number }>;
    }>;
    const failedLines: string[] = [];
    for (const j of jobs) {
      if (j.conclusion === 'failure' || j.conclusion === 'cancelled') {
        const failedStep = j.steps?.find((s) => s.conclusion === 'failure');
        failedLines.push(
          failedStep
            ? `Job "${j.name}" failed at Step #${failedStep.number}: "${failedStep.name}"`
            : `Job "${j.name}" ended with: ${j.conclusion}`
        );
      }
    }
    return failedLines.join(' | ') || `Run #${runId} failed — open GitHub Actions link for full Gradle logs.`;
  } catch {
    return `Run #${runId} failed — check GitHub Actions log.`;
  }
}
