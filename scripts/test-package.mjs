import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const win = process.platform === 'win32';
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const folder = mkdtempSync(join(tmpdir(), 'coworker 安装 '));
const pkg = join(folder, 'node_modules', manifest.name);
const data = join(folder, 'user data');
const env = { DATA_DIR: data, ALLOWED_WORKSPACE_ROOTS: folder, GEMINI_DESKTOP_MODE: 'isolated',
  ENABLE_DESKTOP_CONTROL: 'false', ENABLE_DESKTOP_POWERSHELL: 'false' };

function npm(cwd, ...args) {
  // Use the running npm CLI directly, including on Windows where npm.cmd is a batch file.
  return execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 180_000,
  });
}

async function smoke(command, args, count) {
  const client = new Client({ name: 'package-test', version: '1.0.0' });
  const errors = [];
  client.onerror = error => errors.push(error.message);
  try {
    const transport = new StdioClientTransport({ command, args, cwd: folder, env });
    await client.connect(transport, { timeout: 15_000 });
    assert.equal(client.getServerVersion()?.name, manifest.name);
    assert.equal(client.getServerVersion()?.version, manifest.version);
    const { tools } = await client.listTools();
    assert.equal(tools.length, count);
    assert.equal(tools.some(t => t.name === 'workspace_manage'), count === 14);
    assert.equal(tools.find(t => t.name === 'gemini_run_task')?.annotations?.destructiveHint, true);
    const status = await client.callTool({ name: 'gemini_desktop_status', arguments: {} });
    assert.ok(!status.isError);
    assert.match(status.content[0].text, /Desktop control disabled/);
    assert.deepEqual(errors, []);
    assert.ok(existsSync(join(data, 'gateway.db')));
    assert.ok(!existsSync(join(pkg, '.data')));
    console.log('MCP initialize + tools/list + disabled desktop OK:', count, 'tools');
  } finally {
    await client.close();
  }
}

try {
  const [pack] = JSON.parse(npm(process.cwd(), 'pack', '--json', '--foreground-scripts=false',
    '--pack-destination', folder));
  const helpers = ['native/gemini-uia.ps1', 'native/IsolatedDesktop.cs'];
  const js = readdirSync('src', { recursive: true })
    .filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .map(f => 'dist/' + f.replaceAll('\\', '/').replace(/\.ts$/, '.js'));
  const expected = ['package.json', 'LICENSE', 'README.md', 'README.en.md', 'INSTALL.windows.md',
    '.env.example', ...helpers, ...js];
  assert.deepEqual(pack.files.map(f => f.path).sort(), expected.sort());
  console.log('Verified', pack.entryCount, 'files in', pack.filename, pack.size, 'bytes');

  writeFileSync(join(folder, 'package.json'), '{"private":true}\n');
  npm(folder, 'install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
    '--save-exact', './' + pack.filename);
  for (const path of helpers) assert.deepEqual(readFileSync(join(pkg, path)), readFileSync(path));
  assert.match(readFileSync(join(pkg, 'dist/index.js'), 'utf8'), /^#!\/usr\/bin\/env node\r?\n/);
  // Exercise the installed binding entry without listing windows or sending a message.
  const blocked = spawnSync(process.execPath, [join(pkg, 'dist/desktopBind.js')], {
    cwd: folder, env: { ...process.env, ...env, DATABASE_PATH: ':memory:' }, encoding: 'utf8', timeout: 10_000,
  });
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /Windows desktop control is required/);
  if (win) {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      $tokens = $errors = $null
      [void][System.Management.Automation.Language.Parser]::ParseFile(
        (Join-Path $env:HELPERS 'gemini-uia.ps1'), [ref]$tokens, [ref]$errors)
      if ($errors.Count) { throw ($errors | Out-String) }
      Add-Type -Path (Join-Path $env:HELPERS 'IsolatedDesktop.cs')
    `], { env: { ...process.env, HELPERS: join(pkg, 'native') }, timeout: 30_000 });
  }
  const shim = join(folder, 'node_modules', '.bin', manifest.name + (win ? '.cmd' : ''));
  assert.ok(existsSync(shim));
  await smoke(shim, ['--stdio', '--gemini-only'], 5);
  await smoke(process.execPath, [join(pkg, 'dist/index.js'), '--stdio', '--full'], 14);
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
