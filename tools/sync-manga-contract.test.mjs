import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  mangaContractProjection,
  verifyMangaProjection,
} from './sync-manga-contract.mjs';

const TOOL_PATH = fileURLToPath(new URL('./sync-manga-contract.mjs', import.meta.url));
const REPO_ROOT = resolve(dirname(TOOL_PATH), '..');

function extractReferencedChecks(ifExpr) {
  const checks = [];
  let remaining = ifExpr;
  remaining = remaining.replace(
    /contains\(\s*fromJSON\(\s*'([^']+)'\s*\)\s*,\s*inputs\.checks\s*\)/g,
    (_, rawArray) => {
      const parsed = JSON.parse(rawArray);
      assert.ok(Array.isArray(parsed), `Expected array in fromJSON: ${rawArray}`);
      checks.push(...parsed);
      return '';
    },
  );
  remaining = remaining.replace(/inputs\.checks\s*==\s*(['"])([^'"]+)\1/g, (_, _q, name) => {
    checks.push(name);
    return '';
  });
  assert.equal(
    /inputs\.checks/.test(remaining),
    false,
    `Unrecognized inputs.checks condition syntax in workflow step: ${ifExpr}`,
  );
  return checks;
}

function assertWorkflowNodeSetup(workflowText) {
  const setupMatch = workflowText.match(
    /- uses: actions\/setup-node@[0-9a-f]+\r?\n\s*if: \$\{\{ contains\(fromJSON\('([^']+)'\), inputs\.checks\) \}\}/,
  );
  assert.ok(setupMatch, 'Could not locate actions/setup-node allowlist in validate.yml');
  const setupChecks = new Set(JSON.parse(setupMatch[1]));

  for (const expected of ['plugins', 'contracts', 'theme', 'm1-ui', 'plugin-syntax', 'full']) {
    assert.ok(setupChecks.has(expected), `setup-node allowlist missing expected check '${expected}'`);
  }

  const assetsSection = workflowText.split(/\r?\n  ui-source-gate:/)[0];
  const stepBlocks = assetsSection.split(/\r?\n\s{6}-\s+/).slice(1);
  let inspectedNodeSteps = 0;

  for (const block of stepBlocks) {
    const normalizedBlock = `        ${block}`;
    const runBody = normalizedBlock.match(
      /^ {8}run:\s*([\s\S]*?)(?=\r?\n {8}[A-Za-z0-9_-]+:|(?![\s\S]))/m,
    )?.[1];
    if (!runBody || !/\b(?:node|npm|npx)\b/.test(runBody)) continue;

    const ifExpr = normalizedBlock.match(
      /^ {8}if:\s*([\s\S]*?)(?=\r?\n {8}[A-Za-z0-9_-]+:|(?![\s\S]))/m,
    )?.[1];
    assert.ok(ifExpr, `Step running node/npm lacks an explicit if condition:\n${block}`);

    const referencedChecks = extractReferencedChecks(ifExpr);
    assert.ok(referencedChecks.length > 0, `Could not extract checks from step if condition:\n${ifExpr}`);
    inspectedNodeSteps += 1;
    for (const checkName of referencedChecks) {
      assert.ok(
        setupChecks.has(checkName),
        `validate.yml runs node/npm for '${checkName}' without enabling actions/setup-node`,
      );
    }
  }

  assert.ok(inspectedNodeSteps >= 5, `Expected at least 5 node/npm steps in validate.yml, found ${inspectedNodeSteps}`);
}

test('verifyMangaProjection enforces strict byte + SHA-256 parity including header and JSDoc comments', () => {
  const dir = mkdtempSync(join(tmpdir(), 'manga-contract-sync-'));
  try {
    const sourcePath = join(dir, 'manga.ts');
    const targetPath = join(dir, 'MangaContracts.ts');
    const canonical = '/** doc */\nexport interface Page {\n  readonly url: "https://example.invalid//p";\n}\n';
    writeFileSync(sourcePath, canonical);

    writeFileSync(targetPath, mangaContractProjection(canonical));
    assert.doesNotThrow(() => verifyMangaProjection({ sourcePath, targetPath }));

    writeFileSync(targetPath, canonical);
    assert.throws(() => verifyMangaProjection({ sourcePath, targetPath }), /stale/);

    writeFileSync(targetPath, mangaContractProjection('export interface Page {\n  readonly url: "https://example.invalid//p";\n}\n'));
    assert.throws(() => verifyMangaProjection({ sourcePath, targetPath }), /stale/);

    writeFileSync(targetPath, mangaContractProjection('/** doc */\nexport interface Page {\n  readonly url: number;\n}\n'));
    assert.throws(() => verifyMangaProjection({ sourcePath, targetPath }), /stale/);

    assert.throws(() => verifyMangaProjection({ sourcePath, targetPath: join(dir, 'Missing.ts') }), /stale/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sync-manga-contract CLI rejects unsupported arguments such as legacy --check-declarations', () => {
  const res = spawnSync(process.execPath, [TOOL_PATH, '--check-declarations'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /Usage: sync-manga-contract\.mjs --check\|--write/);
});

test('Reader-UI validate.yml provisions setup-node for every check branch running node or npm', () => {
  const workflowText = readFileSync(join(REPO_ROOT, '.github/workflows/validate.yml'), 'utf8');
  assertWorkflowNodeSetup(workflowText);
});

test('workflow setup-node guard catches fromJSON+== hybrid, multiline if, and ignores name mentions', () => {
  assert.deepEqual(
    extractReferencedChecks(
      "${{ contains(fromJSON('[\"new-check\"]'), inputs.checks) ||\n            inputs.checks == 'full' }}",
    ),
    ['new-check', 'full'],
  );
  assert.throws(
    () => extractReferencedChecks("${{ inputs.checks != 'plugins' }}"),
    /Unrecognized inputs\.checks/,
  );

  const syntheticBypass = `
jobs:
  assets:
    steps:
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        if: \${{ contains(fromJSON('["plugins","contracts","theme","m1-ui","plugin-syntax","full"]'), inputs.checks) }}
      - name: node Mention In Name Only
        if: \${{ inputs.checks == 'colors' }}
        run: python3 tools/validate.py --checks colors
      - name: Bypass Via Mixed Clause
        if: \${{ contains(fromJSON('["unregistered"]'), inputs.checks) ||
          inputs.checks == 'full' }}
        run: node --test foo.test.mjs
      - name: S2
        if: \${{ inputs.checks == 'plugins' }}
        run: npm ci
      - name: S3
        if: \${{ inputs.checks == 'contracts' }}
        run: node --test a.test.mjs
      - name: S4
        if: \${{ inputs.checks == 'theme' }}
        run: node --test b.test.mjs
      - name: S5
        if: \${{ inputs.checks == 'm1-ui' }}
        run: node --test c.test.mjs
  ui-source-gate:
    runs-on: ubuntu-24.04
`;
  assert.throws(() => assertWorkflowNodeSetup(syntheticBypass), /'unregistered' without enabling actions\/setup-node/);
});
