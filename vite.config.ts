import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';

const pkg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8')) as {
  version: string;
};
const iconSvg = fs.readFileSync(path.resolve(import.meta.dirname, 'assets/icon.svg'), 'utf-8');
const iconDataUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg, 'utf-8').toString('base64')}`;

function resolveGithubRepo(): string {
  const fromEnv = process.env.GITHUB_REPOSITORY?.trim();
  if (fromEnv && /^[^/]+\/[^/]+$/.test(fromEnv)) {
    return fromEnv;
  }
  try {
    const remote = execSync('git remote get-url origin', {
      cwd: import.meta.dirname,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    const match = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
    if (match) return match[1];
  } catch {
    // fallback when remote is not configured yet
  }
  return 'owner/Linux-SB-Plugin';
}

const scriptVersion = (process.env.RELEASE_VERSION || pkg.version).replace(/^v/i, '');
const githubRepo = resolveGithubRepo();
const repoUrl = `https://github.com/${githubRepo}`;
const releaseDownloadBase = `${repoUrl}/releases/latest/download`;

export default defineConfig({
  define: {
    __GITHUB_REPO__: JSON.stringify(githubRepo),
    __APP_VERSION__: JSON.stringify(scriptVersion),
  },
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: 'Linux SB 助手 (称号系统)',
        namespace: repoUrl,
        version: scriptVersion,
        description:
          '面向 https://linux.sb 的模块化辅助插件（首批支持称号系统：百连抽统计、链式熔炼、SSR 回收防亏、交易市场行情与批量上架）',
        author: 'Stellan Moone',
        icon: iconDataUri,
        homepageURL: repoUrl,
        supportURL: `${repoUrl}/issues`,
        downloadURL: `${releaseDownloadBase}/linux-sb-plugin.user.js`,
        updateURL: `${releaseDownloadBase}/linux-sb-plugin.meta.js`,
        match: ['https://linux.sb/*'],
        grant: ['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_xmlhttpRequest'],
        connect: ['raw.githubusercontent.com', 'cdn.jsdelivr.net'],
        'run-at': 'document-end',
      },
      build: {
        fileName: 'linux-sb-plugin.user.js',
        metaFileName: true,
      },
    }),
  ],
});
