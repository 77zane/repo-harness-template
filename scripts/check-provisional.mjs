#!/usr/bin/env node
/**
 * 暂行决策防残留门禁（扫描受管/未忽略文本文件，尊重 .gitignore）：
 * 就近一行 provisional 标记，括号内 since=YYYY-MM-DD（默认 since + 15 天到期）
 * 或 long-term（长期暂行，跳过到期检查但必须带理由）；可选 ttl=N 覆盖默认窗口。
 * 到期未处理（转正/移除/重确认 since）即报红，把"防残留"从口号变成确定性门禁。
 * 标记格式明细与示例见 docs/DEVELOPMENT.md（文档示例须放代码围栏内，扫描时会被剔除）。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const DEFAULT_PROVISIONAL_TTL_DAYS = 15;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', '.scratch']);
const LOCAL_PRIVATE_RE =
  /(?:^|\/)(?:\.env(?!\.example$)(?:\.[^/]+)?|AGENTS\.override\.md|HANDOFF\.md|[^/]+\.local\.[^/]+|[^/]+\.log)$/i;
// 拼接 token 防止本脚本扫描自身源码时误报；前缀边界排除 foo_provisional() 类函数名。
// 只捕获括号参数，理由取"本标记到下一标记之间"的文本，避免同行多标记时贪婪吞掉后续标记。
const MARKER_RE = new RegExp('(?<![A-Za-z0-9_])' + 'provisional' + '\\(([^)]*)\\)', 'g');
const SINCE_RE = /\bsince=([^\s,]*)/;
const TTL_RE = /\bttl=([^\s,]*)/;
const TRAILING_COMMENT_CLOSE_RE = /(?:\*\/|-->)\s*$/;
const DAY_MS = 86400000;

/**
 * 优先通过 git ls-files 获取受管及未忽略文件，确保完全尊重 .gitignore。
 * @param {string} rootDir
 * @returns {string[] | null}
 */
function listGitVisibleFiles(rootDir) {
  try {
    const inside = execFileSync('git', ['rev-parse', '--is-inside-work-tree'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (inside !== 'true') return null;
    const out = execFileSync(
      'git',
      ['-c', 'core.quotepath=false', 'ls-files', '-co', '--exclude-standard', '-z'],
      { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return out
      .split('\0')
      .filter(Boolean)
      .map((rel) => join(rootDir, rel))
      .filter((abs) => existsSync(abs) && statSync(abs).isFile());
  } catch {
    return null;
  }
}

/**
 * 非 Git 环境兜底遍历（显式跳过忽略目录与本地私有文件）。
 * @param {string} rootDir
 * @param {string} dir
 * @param {string[]} acc
 */
function walkFallbackFiles(rootDir, dir = rootDir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFallbackFiles(rootDir, full, acc);
    } else {
      const rel = relative(rootDir, full).replace(/\\/g, '/');
      if (!LOCAL_PRIVATE_RE.test(rel)) acc.push(full);
    }
  }
  return acc;
}

/**
 * 剔除 Markdown 围栏代码块与行内代码（维持行号），避免把文档里的格式示例当成真实标记。
 * @param {string} text
 */
function stripMdCode(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let fenceChar = null;
  let fenceLen = 0;
  for (const line of lines) {
    if (fenceChar) {
      const closeRe = new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
      }
      out.push('');
      continue;
    }
    const openMatch = /^\s*(`{3,}|~{3,})/.exec(line);
    if (openMatch) {
      fenceChar = openMatch[1][0];
      fenceLen = openMatch[1].length;
      out.push('');
      continue;
    }
    out.push(line.replace(/`[^`\n]+`/g, (m) => ' '.repeat(m.length)));
  }
  return out.join('\n');
}

/**
 * @param {Date} d
 */
function utcMidnight(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * 严格解析 YYYY-MM-DD 为 UTC 日期；非法日历日期（如 2026-02-30）返回 null。
 * @param {string} s
 * @returns {Date | null}
 */
function parseUtcDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

/**
 * @param {string} file
 * @param {number} line
 * @param {string} rule
 * @param {string} hint
 */
function violation(file, line, rule, hint) {
  return { file, line, rule, hint };
}

/**
 * 扫描单文件内容中的 provisional 标记，返回违规列表。
 * @param {string} relPath
 * @param {string} content
 * @param {Date} [today]
 */
export function findProvisionalViolations(relPath, content, today = new Date()) {
  const normalized = relPath.replace(/\\/g, '/');
  const text = normalized.toLowerCase().endsWith('.md') ? stripMdCode(content) : content;
  const allowFixture = normalized.startsWith('tests/architecture/');
  const lines = text.split(/\r?\n/);
  const rawLines = content.split(/\r?\n/);
  const todayUtc = utcMidnight(today);
  const violations = [];

  lines.forEach((line, idx) => {
    if (allowFixture && (rawLines[idx] ?? '').includes('harness-fixture')) return;
    MARKER_RE.lastIndex = 0;
    const matches = [];
    let m;
    while ((m = MARKER_RE.exec(line)) !== null) matches.push(m);
    matches.forEach((mm, k) => {
      const inner = mm[1].trim();
      const segEnd = k + 1 < matches.length ? matches[k + 1].index : line.length;
      let reason = line.slice(mm.index + mm[0].length, segEnd).trim().replace(TRAILING_COMMENT_CLOSE_RE, '').trim();
      if (reason.startsWith(':') || reason.startsWith('：')) reason = reason.slice(1).trim();
      const lineNo = idx + 1;

      if (inner === 'long-term') {
        if (!reason) {
          violations.push(violation(normalized, lineNo, 'provisional-no-reason', '长期暂行标记必须带理由'));
        }
        return;
      }

      if (!reason) {
        violations.push(violation(normalized, lineNo, 'provisional-no-reason', '暂行标记必须带理由'));
      }
      const sinceMatch = SINCE_RE.exec(inner);
      if (!sinceMatch) {
        violations.push(
          violation(normalized, lineNo, 'provisional-missing-since', '暂行标记缺 since=YYYY-MM-DD（长期暂行请改用 long-term）'),
        );
        return;
      }
      const since = parseUtcDate(sinceMatch[1]);
      if (!since) {
        violations.push(violation(normalized, lineNo, 'provisional-bad-since', `since 日期非法：${sinceMatch[1]}`));
        return;
      }
      let ttl = DEFAULT_PROVISIONAL_TTL_DAYS;
      const ttlMatch = TTL_RE.exec(inner);
      if (ttlMatch) {
        const rawTtl = ttlMatch[1];
        ttl = /^\d+$/.test(rawTtl) ? Number(rawTtl) : Number.NaN;
        if (!Number.isSafeInteger(ttl) || ttl <= 0) {
          violations.push(violation(normalized, lineNo, 'provisional-bad-ttl', 'ttl 必须为正整数'));
          return;
        }
      }
      const expiry = new Date(since.getTime() + ttl * DAY_MS);
      if (todayUtc.getTime() > expiry.getTime()) {
        violations.push(
          violation(
            normalized,
            lineNo,
            'provisional-expired',
            `暂行决策已超期（since=${sinceMatch[1]} + ${ttl} 天），请转正/移除或重确认 since`,
          ),
        );
      }
    });
  });

  return violations;
}

/**
 * @param {string} [rootDir]
 * @param {{ today?: Date }} [options]
 */
export function checkProvisional(rootDir = ROOT, options = {}) {
  const today = options.today ?? new Date();
  const files = listGitVisibleFiles(rootDir) ?? walkFallbackFiles(rootDir);
  const violations = [];
  let fileCount = 0;

  for (const abs of files) {
    const raw = readFileSync(abs);
    if (raw.length === 0 || raw.includes(0)) continue;
    fileCount += 1;
    const rel = relative(rootDir, abs).replace(/\\/g, '/');
    violations.push(...findProvisionalViolations(rel, raw.toString('utf8'), today));
  }

  return { fileCount, violations };
}

/**
 * @param {string} metaUrl
 */
function isCliEntry(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(metaUrl);
  }
}

if (isCliEntry(import.meta.url)) {
  const { fileCount, violations } = checkProvisional();
  if (violations.length > 0) {
    console.error(`FAIL check-provisional（发现 ${violations.length} 处超期/非法暂行标记）：`);
    for (const v of violations) console.error(`  - ${v.file}:${v.line} [${v.rule}] ${v.hint}`);
    process.exit(1);
  }
  console.log(`PASS check-provisional（已检查 ${fileCount} 个文件，未发现超期/非法暂行标记）`);
}
