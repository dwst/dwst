/*

  Authors: Toni Ruottu, Finland 2010-2026

  This file is part of Dark WebSocket Terminal.

  CC0 1.0 Universal, http://creativecommons.org/publicdomain/zero/1.0/

  To the extent possible under law, Dark WebSocket Terminal developers have waived all
  copyright and related or neighboring rights to Dark WebSocket Terminal.

*/

// Assembles the dwst.github.io release tree in ./release/.
//
// usage: node tools/release.mjs <command>...
//
//   clone    replace ./release/ with a fresh clone of dwst.github.io,
//            without its .git directory (local use; CD clones over SSH)
//   overlay  copy each version directory from ./build/ into ./release/
//   link     point release/index.html, release/service_worker.js and
//            release/styleguide/index.html at the highest stable 2.x.y
//            version directory (the style guide only if that version has
//            one; releases before it keep the existing page)
//
// Commands run in the order given, e.g. `clone overlay link`.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const projectRoot = path.resolve(import.meta.dirname, '..');
const buildBase = path.join(projectRoot, 'build');
const releaseBase = path.join(projectRoot, 'release');
const releaseRepo = 'https://github.com/dwst/dwst.github.io.git';

const rootLinks = [
  { link: 'index.html', target: 'dwst.html', optional: false },
  {
    link: 'service_worker.js',
    target: path.join('scripts', 'service_worker.js'),
    optional: false,
  },
  {
    link: path.join('styleguide', 'index.html'),
    target: path.join('styleguide', 'index.html'),
    optional: true,
  },
];

function remove(target) {
  // Refuse to delete anything that is not strictly inside the repository,
  // so a bad path or an unexpected working directory cannot wipe out
  // unrelated files.
  const resolved = path.resolve(target);
  const relative = path.relative(projectRoot, resolved);
  const outside =
    relative === '' ||
    relative.split(path.sep)[0] === '..' ||
    path.isAbsolute(relative);
  if (outside) {
    throw new Error(
      `Refusing to delete ${resolved}: not inside ${projectRoot}`,
    );
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

function clone() {
  remove(releaseBase);
  execFileSync('git', ['clone', releaseRepo, releaseBase], {
    stdio: 'inherit',
  });
  remove(path.join(releaseBase, '.git'));
}

// Version directories are named after `git describe --tags`: 2.6.6 for a
// release, 2.6.6-58-gbbe5df2 for a pre-release. Anything else in build/,
// such as the root styleguide/ link, is not overlaid.
const versionDirPattern = /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u;

function overlay() {
  const versionDirs = fs
    .readdirSync(buildBase, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && versionDirPattern.test(entry.name),
    );
  if (versionDirs.length === 0) {
    throw new Error(`No version directories in ${buildBase}`);
  }
  for (const entry of versionDirs) {
    fs.cpSync(
      path.join(buildBase, entry.name),
      path.join(releaseBase, entry.name),
      { recursive: true },
    );
  }
}

function isStableRelease(entry) {
  return (
    entry.isDirectory() &&
    entry.name.startsWith('2.') &&
    entry.name.includes('-') === false
  );
}

function compareVersions(a, b) {
  if (a.includes('-') || b.includes('-')) {
    throw new Error('Cannot compare unstable version numbers');
  }
  const [aMajor, aMinor, aPatch] = a.split('.').map((x) => parseInt(x, 10));
  const [bMajor, bMinor, bPatch] = b.split('.').map((x) => parseInt(x, 10));
  if (aMajor > bMajor) {
    return -1;
  }
  if (bMajor > aMajor) {
    return 1;
  }
  if (aMinor > bMinor) {
    return -1;
  }
  if (bMinor > aMinor) {
    return 1;
  }
  if (aPatch > bPatch) {
    return -1;
  }
  if (bPatch > aPatch) {
    return 1;
  }
  return 0;
}

function latestRelease() {
  const stableReleases = fs
    .readdirSync(releaseBase, { withFileTypes: true })
    .filter(isStableRelease)
    .map((entry) => entry.name);
  if (stableReleases.length === 0) {
    throw new Error(`No stable 2.x.y release directories in ${releaseBase}`);
  }
  stableReleases.sort(compareVersions);
  return stableReleases[0];
}

function link() {
  const latest = latestRelease();
  const available = rootLinks.filter(
    (rootLink) =>
      rootLink.optional === false ||
      fs.existsSync(path.join(releaseBase, latest, rootLink.target)),
  );
  for (const rootLink of available) {
    const linkPath = path.join(releaseBase, rootLink.link);
    const target = path.join(releaseBase, latest, rootLink.target);
    fs.mkdirSync(path.dirname(linkPath), { recursive: true });
    fs.rmSync(linkPath, { force: true });
    fs.symlinkSync(path.relative(path.dirname(linkPath), target), linkPath);
  }
}

const commands = { clone, overlay, link };

const requested = process.argv.slice(2);
if (requested.length === 0) {
  throw new Error('usage: node tools/release.mjs (clone|overlay|link)...');
}
const unknown = requested.filter(
  (name) => Object.hasOwn(commands, name) === false,
);
if (unknown.length > 0) {
  throw new Error(`Unknown command: ${unknown.join(', ')}`);
}
for (const name of requested) {
  commands[name]();
}
