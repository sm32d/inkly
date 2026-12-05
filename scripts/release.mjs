// Usage: npm run release -- 0.3.0 [--push]
// Bumps the version in every manifest, builds, commits "Release X.Y.Z" and tags vX.Y.Z.
// Pushing the tag starts the release workflow (.github/workflows/release.yml).
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [version, ...flags] = process.argv.slice(2);
const push = flags.includes('--push');
const run = (cmd, args, opts = {}) => {
  const o = { encoding: 'utf8', stdio: opts.stdio ?? 'pipe' };
  // npm is a .cmd shim on Windows, which needs a shell; all its arguments here are fixed strings.
  const out = cmd === 'npm' ? execSync(`npm ${args.join(' ')}`, o) : execFileSync(cmd, args, o);
  return out?.trim() ?? '';
};
const fail = (m) => {
  console.error(`release: ${m}`);
  process.exit(1);
};

if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) fail('give a version like 0.3.0 (MAJOR.MINOR.PATCH, no "v").');
const current = JSON.parse(readFileSync('package.json', 'utf8')).version;
const higher = (x, y) => {
  const [p, q] = [x.split('.').map(Number), y.split('.').map(Number)];
  const i = [0, 1, 2].find((k) => p[k] !== q[k]);
  return i !== undefined && p[i] > q[i];
};
if (!higher(version, current)) fail(`${version} must be higher than the current version ${current}.`);
if (run('git', ['branch', '--show-current']) !== 'main') fail('switch to main first.');
if (run('git', ['status', '--porcelain'])) fail('commit or stash your changes first.');
if (run('git', ['tag', '--list', `v${version}`])) fail(`tag v${version} already exists. Tags are never reused; pick the next version.`);

/** Replace the first match, keeping the file's line endings. */
function edit(file, re, to) {
  const t = readFileSync(file, 'utf8');
  if (!re.test(t)) fail(`could not find the version in ${file}.`);
  writeFileSync(file, t.replace(re, to));
}
edit('package.json', /("version":\s*")[^"]+(")/, `$1${version}$2`);
edit('src-tauri/tauri.conf.json', /("version":\s*")[^"]+(")/, `$1${version}$2`);
edit('src-tauri/Cargo.toml', /^(version\s*=\s*")[^"]+(")/m, `$1${version}$2`);
edit('src-tauri/Cargo.lock', /(name = "inkly"\r?\nversion = ")[^"]+(")/, `$1${version}$2`);
run('npm', ['install', '--package-lock-only']);

console.log('Building to check the release…');
run('npm', ['run', 'build'], { stdio: 'inherit' });

run('git', ['add', '-A']);
run('git', ['commit', '-m', `Release ${version}`]);
run('git', ['tag', `v${version}`]);
console.log(`Committed and tagged v${version} (was ${current}).`);
if (push) {
  run('git', ['push', 'origin', 'main', `v${version}`], { stdio: 'inherit' });
  console.log('Pushed. Watch the Actions tab for the release build.');
} else {
  console.log(`Not pushed yet. When ready:\n  git push origin main v${version}`);
}
