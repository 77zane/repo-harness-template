import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkBoundaries, checkSourceContent } from '../../scripts/check-boundaries.mjs';
import { checkProvisional, findProvisionalViolations } from '../../scripts/check-provisional.mjs';
import { collectTestFiles, countSkipped, resolveModeGates } from '../../scripts/run-gates.mjs';
import { checkDocBudgets, countUnits } from '../../scripts/verify-doc-budgets.mjs';
import { verifyMarkdownLinks } from '../../scripts/verify-md-links.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..', '..');

/**
 * 在系统临时目录中执行隔离回调并确保结束清理。
 * @param {(dir: string) => void} fn
 */
function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'harness-guard-'));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * 可证伪的文档锚点与现行结构性门禁反例自测。
 */

test('AGENTS.md、README.md 与 docs/DEVELOPMENT.md 入口完整且动态覆盖全部现行门禁', () => {
  const agentsMd = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
  const readmeMd = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.ok(agentsMd.includes('docs/ARCHITECTURE.md'), 'AGENTS.md 必须指向 docs/ARCHITECTURE.md');
  assert.ok(agentsMd.includes('docs/DEVELOPMENT.md'), 'AGENTS.md 必须指向 docs/DEVELOPMENT.md');
  assert.ok(agentsMd.includes('docs/pending-alignment.md'), 'AGENTS.md 必须指向 docs/pending-alignment.md');
  assert.ok(existsSync(join(ROOT, 'docs/pending-alignment.md')), '必须存在 docs/pending-alignment.md');
  assert.ok(readmeMd.includes('docs/DEVELOPMENT.md'), 'README.md 必须指向 docs/DEVELOPMENT.md');
  assert.ok(readmeMd.includes('docs/ARCHITECTURE.md'), 'README.md 必须指向 docs/ARCHITECTURE.md');
  assert.ok(readmeMd.includes('AGENTS.md'), 'README.md 必须指向 AGENTS.md');

  const devDoc = readFileSync(join(ROOT, 'docs/DEVELOPMENT.md'), 'utf8');
  for (const requiredRef of ['.github/workflows/ci.yml', 'scripts/run-gates.mjs']) {
    assert.ok(devDoc.includes(requiredRef), `docs/DEVELOPMENT.md 必须说明 ${requiredRef}`);
  }
  for (const gate of resolveModeGates('check', ROOT)) {
    assert.ok(devDoc.includes(`\`${gate.id}\``), `docs/DEVELOPMENT.md 必须记录门禁 \`${gate.id}\``);
  }

  const budgetManifest = JSON.parse(readFileSync(join(ROOT, 'scripts/doc-budgets.manifest.json'), 'utf8'));
  for (const budgetedDoc of ['AGENTS.md', 'docs/ARCHITECTURE.md', 'docs/DEVELOPMENT.md']) {
    assert.ok(Object.hasOwn(budgetManifest, budgetedDoc), `doc-budgets.manifest.json 必须纳入 ${budgetedDoc}`);
  }
});

test('run-gates 必须动态发现全部三层测试文件，并在任意测试层清空或模式非法时报错', () => {
  const unitFiles = collectTestFiles(['unit'], ROOT);
  assert.ok(unitFiles.includes('tests/unit/ring-buffer.test.mjs'));
  assert.ok(unitFiles.includes('tests/unit/quota-service.test.mjs'));

  const allFiles = collectTestFiles(['unit', 'boundary', 'architecture'], ROOT);
  assert.ok(allFiles.includes('tests/boundary/attach-replay.test.mjs'));
  assert.ok(allFiles.includes('tests/architecture/doc-and-harness-guards.test.mjs'));

  assert.deepEqual(
    resolveModeGates('quick', ROOT).map((g) => g.id),
    ['boundaries', 'test:unit'],
  );
  assert.deepEqual(
    resolveModeGates('check', ROOT).map((g) => g.id),
    ['doc-budgets', 'md-links', 'boundaries', 'provisional', 'tests'],
  );
  assert.throws(() => resolveModeGates('unknown-mode', ROOT), /未知模式/);

  withTempDir((dir) => {
    mkdirSync(join(dir, 'tests/unit'), { recursive: true });
    writeFileSync(join(dir, 'tests/unit/a.test.mjs'), 'export {};\n');
    // 缺少 tests/boundary/ 时，check 模式必须拒绝静默通过。
    assert.throws(() => resolveModeGates('check', dir), /tests\/boundary\//);
  });
});

test('run-gates 必须从测试输出中取出未执行的用例数（跳过与 todo），不被用例名干扰', () => {
  assert.equal(countSkipped('ℹ pass 14\nℹ fail 0\nℹ skipped 1\nℹ todo 2\n'), 3);
  assert.equal(countSkipped('# pass 14\r\n# skipped 12\r\n# todo 0\r\n'), 12);
  assert.equal(countSkipped('\u001b[34mℹ skipped 4\u001b[39m\n\u001b[34mℹ todo 0\u001b[39m\n'), 4);
  assert.equal(countSkipped('✔ skipped 9 个分块 (1ms)\nℹ skipped 0\nℹ todo 0\n'), 0);
});

test('docs/ARCHITECTURE.md 中引用的所有源码锚点存在，且每个业务域都有 contract.md', () => {
  const arch = readFileSync(join(ROOT, 'docs/ARCHITECTURE.md'), 'utf8');
  const matches = [...arch.matchAll(/`(src\/[a-zA-Z0-9_./-]+\.(?:mjs|md))`/g)].map((m) => m[1]);
  assert.ok(matches.length >= 5, 'docs/ARCHITECTURE.md 应包含完整的源码锚点');
  for (const relPath of matches) {
    assert.ok(existsSync(join(ROOT, relPath)), `docs/ARCHITECTURE.md 引用了不存在的锚点：${relPath}`);
  }

  const domainsDir = join(ROOT, 'src/domains');
  const domains = readdirSync(domainsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  assert.ok(domains.length >= 2);
  for (const d of domains) {
    assert.ok(
      existsSync(join(domainsDir, d.name, 'contract.md')),
      `业务域 "${d.name}" 缺少 src/domains/${d.name}/contract.md`,
    );
  }
});

test('反例自测：verify-doc-budgets 必须拦截超预算、缺失文件与非法清单，并按 LF 稳定计字节', () => {
  assert.equal(countUnits('检查清单 AGENTS.md check'), 6);

  withTempDir((dir) => {
    mkdirSync(join(dir, 'scripts'), { recursive: true });
    writeFileSync(join(dir, 'OK.md'), '一行测试\r\n两行测试\r\n');
    writeFileSync(join(dir, 'OVER.md'), '超限内容'.repeat(20) + '\n');
    writeFileSync(
      join(dir, 'scripts/doc-budgets.manifest.json'),
      JSON.stringify({
        'OK.md': { maxUnits: 20, maxBytes: 26 },
        'OVER.md': { maxUnits: 10, maxBytes: 50 },
        'MISSING.md': { maxUnits: 10 },
        'BAD.md': { maxUnits: '100' },
      }),
    );

    const { failures } = checkDocBudgets(dir);
    assert.ok(!failures.some((f) => f.startsWith('OK.md')), 'CRLF 规范化后 OK.md 不应误判超字节');
    assert.ok(failures.some((f) => f.startsWith('OVER.md') && f.includes('有效词字数')));
    assert.ok(failures.some((f) => f.startsWith('OVER.md') && f.includes('字节数')));
    assert.ok(failures.some((f) => f.startsWith('MISSING.md')));
    assert.ok(failures.some((f) => f.startsWith('BAD.md')));
  });
});

test('反例自测：verify-md-links 必须拦截断链与畸形 URL，并正确处理缩进代码块、查询串与私有文档', () => {
  withTempDir((dir) => {
    writeFileSync(join(dir, 'target file.md'), '# ok\n');
    writeFileSync(join(dir, 'AGENTS.override.md'), '[broken](missing-in-local.md)\n');
    writeFileSync(
      join(dir, 'doc.md'),
      [
        '[ok-query](target%20file.md?plain=1#top)',
        '[ok-angle](<target file.md>)',
        '[ok-scheme](data:text/plain;base64,SGk=)',
        '- 示例：',
        '  ```md',
        '  [ignored-in-indented-fence](does-not-exist.md)',
        '  ```',
        '[real-broken](./not-found.md)',
        '[bad-pct](./100%ZZ.md)',
      ].join('\n') + '\n',
    );

    const { failures } = verifyMarkdownLinks(dir);
    assert.equal(failures.length, 2, `预期 2 处失败，实际：${failures.join('; ')}`);
    assert.ok(failures.some((f) => f.includes('not-found.md')));
    assert.ok(failures.some((f) => f.includes('100%ZZ.md')));
  });
});

test('反例自测：check-boundaries 必须拦截静态/动态跨域、空 catch 与 500 行边界，且不被字符串/注释欺骗', () => {
  // 基础规则
  assert.ok(
    checkSourceContent(
      'src/domains/replay/bad.mjs',
      "import { QuotaService } from '../quota/quota-service.mjs';\n",
    ).some((v) => v.includes('no-cross-domain')),
  );
  assert.ok(
    checkSourceContent(
      'src/domains/replay/bad.mjs',
      "import { createApp } from '../../app/server.mjs';\n",
    ).some((v) => v.includes('domain-layer')),
  );
  assert.ok(
    checkSourceContent(
      'src/foundation/bad.mjs',
      "import { ReplayService } from '../domains/replay/replay-service.mjs';\n",
    ).some((v) => v.includes('foundation-isolation')),
  );

  // 曾被正则绕过的边界场景
  assert.ok(
    checkSourceContent(
      'src/domains/replay/dyn.mjs',
      "const m = await import('../quota/quota-service.mjs');\n",
    ).some((v) => v.includes('no-cross-domain')),
  );
  assert.ok(
    checkSourceContent(
      'src/domains/replay/nospace.mjs',
      "import { QuotaService } from'../quota/quota-service.mjs';\n",
    ).some((v) => v.includes('no-cross-domain')),
  );
  assert.ok(
    checkSourceContent(
      'src/domains/replay/export-side.mjs',
      [
        'export const A = 1;',
        "import '../quota/quota-service.mjs';",
        "import { ValidationError } from '../../foundation/errors.mjs';",
      ].join('\n') + '\n',
    ).some((v) => v.includes('no-cross-domain')),
  );
  assert.ok(
    checkSourceContent(
      'src/domains/replay/url-catch.mjs',
      'const u = "https://x.com"; try { work(); } catch {}\n',
    ).some((v) => v.includes('no-silent-catch')),
  );
  assert.equal(
    checkSourceContent(
      'src/domains/replay/glob-comment.mjs',
      [
        'const g = "src/*";',
        "import { QuotaService } from '../quota/quota-service.mjs';",
        'try { work(); } catch {}',
        '/* real comment */',
      ].join('\n') + '\n',
    ).length,
    2,
  );
  // 字符串里的 from 文本不应假阳性
  assert.equal(
    checkSourceContent(
      'src/domains/replay/safe-str.mjs',
      'export function f() { return "loaded from \'../quota/quota-service.mjs\'"; }\n',
    ).length,
    0,
  );
  // 500 行带尾换行合法，501 行拦截，带理由豁免放行
  assert.equal(checkSourceContent('src/app/ok500.mjs', 'const x = 1;\n'.repeat(500)).length, 0);
  assert.ok(
    checkSourceContent('src/app/over501.mjs', 'const x = 1;\n'.repeat(501)).some((v) =>
      v.includes('file-size-cap'),
    ),
  );
  assert.equal(
    checkSourceContent(
      'src/app/exempt501.mjs',
      '// harness-allow(file-size-cap): 生成状态机表\n' + 'const x = 1;\n'.repeat(501),
    ).length,
    0,
  );

  // 空 src/ 必须失败（防 0 文件静默 PASS）
  withTempDir((dir) => {
    assert.ok(checkBoundaries(dir).violations.length > 0);
  });
});

test('反例自测：check-provisional 必须拦截超期/缺日期/缺理由，放行未过期与长期豁免，并忽略文档示例', () => {
  // 用变量拼接 token，避免本测试源码被 provisional 门禁自扫描误报。
  const P = 'provisional';
  const today = new Date('2026-12-01T00:00:00Z');
  const scan = (content, rel = 'src/app/x.mjs') => findProvisionalViolations(rel, content, today);
  const rules = (content, rel) => scan(content, rel).map((v) => v.rule);

  // 超期（since+15 天已过）必红；未过期与恰好到期当天放行。
  assert.deepEqual(rules(`${P}(since=2026-11-01): 旧暂行\n`), ['provisional-expired']);
  assert.deepEqual(rules(`${P}(since=2026-11-25): 新暂行\n`), []);
  assert.deepEqual(rules(`${P}(since=2026-11-16): 恰好到期当天\n`), []);

  // 缺 since / 缺理由 / 非法日历日期 / 非法 ttl 必红。
  assert.deepEqual(rules(`${P}(foo): 理由\n`), ['provisional-missing-since']);
  assert.deepEqual(rules(`${P}(since=2026-11-25)\n`), ['provisional-no-reason']);
  assert.deepEqual(rules(`${P}(since=2026-02-30): 理由\n`), ['provisional-bad-since']);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=0): 理由\n`), ['provisional-bad-ttl']);

  // ttl 覆盖默认窗口；long-term 带理由放行、缺理由必红。
  assert.deepEqual(rules(`${P}(since=2026-11-01, ttl=60): 理由\n`), []);
  assert.deepEqual(rules(`${P}(long-term): 等上游修复，ETA 未知\n`), []);
  assert.deepEqual(rules(`${P}(long-term)\n`), ['provisional-no-reason']);

  // 硬化反例：同行多标记不吞后续、long-term 严格匹配、非法 since/ttl 及注释尾符/空理由必红，不误报函数名后缀。
  assert.deepEqual(rules(`${P}(since=2026-11-25): 新 ${P}(since=2026-11-01): 旧\n`), ['provisional-expired']);
  assert.deepEqual(rules(`${P}(long-term-forever): 理由\n`), ['provisional-missing-since']);
  assert.deepEqual(rules(`${P}(mysince=2026-11-25): 理由\n`), ['provisional-missing-since']);
  assert.deepEqual(rules(`${P}(since=2026-11-259): 理由\n`), ['provisional-bad-since']);
  assert.deepEqual(rules(`/* ${P}(since=2026-11-25) */\n`), ['provisional-no-reason']);
  assert.deepEqual(rules(`<!-- ${P}(long-term) -->\n`), ['provisional-no-reason']);
  assert.deepEqual(rules(`function check_${P}(x) {}\n`), []);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=-5): 理由\n`), ['provisional-bad-ttl']);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=abc): 理由\n`), ['provisional-bad-ttl']);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=30d): 理由\n`), ['provisional-bad-ttl']);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=1.5): 理由\n`), ['provisional-bad-ttl']);
  assert.deepEqual(rules(`${P}(since=2026-11-25, ttl=): 理由\n`), ['provisional-bad-ttl']);

  // harness-fixture 逃生口仅限 tests/architecture/，其它目录不豁免。
  const expiredFixture = `${P}(since=2026-11-01): 旧 // harness-fixture\n`;
  assert.deepEqual(rules(expiredFixture, 'tests/architecture/fake.test.mjs'), []);
  assert.deepEqual(rules(expiredFixture, 'tests/unit/fake.test.mjs'), ['provisional-expired']);

  // Markdown 围栏与行内代码里的格式示例必须被忽略，围栏外的真实标记仍要拦。
  const md = [
    '说明文字',
    '```js',
    `${P}(since=2026-11-01): 围栏内示例`,
    '```',
    `行内 \`${P}(since=2026-11-01): 示例\` 忽略`,
    `${P}(since=2026-11-01): 围栏外真实超期`,
  ].join('\n') + '\n';
  assert.deepEqual(rules(md, 'docs/x.md'), ['provisional-expired']);

  // 整目录扫描：空目录放行；含超期标记的文件必红。
  withTempDir((dir) => {
    assert.equal(checkProvisional(dir, { today }).violations.length, 0);
    writeFileSync(join(dir, 'a.mjs'), `// ${P}(since=2026-11-01): 旧\n`);
    const res = checkProvisional(dir, { today });
    assert.equal(res.violations.length, 1);
    assert.equal(res.violations[0].rule, 'provisional-expired');
  });
});
