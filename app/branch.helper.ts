#!/usr/bin/env node

// Lives in app/, not the repo root: app/package.json makes Node run it as an ES module without a warning, and app's
// tsc, ESLint and Prettier check it.

import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { dirname, join, isAbsolute, parse, resolve } from 'node:path';

/**
 * Conventional Branch 1.1.0, but with only `main` as trunk, an extra `infra` type and no AI agent types.
 * @see https://conventionalbranch.org/
 */
const trunkBranches = ['main'];
const types = ['feature', 'feat', 'bugfix', 'fix', 'hotfix', 'release', 'chore', 'infra'];
// Hyphens separate words and dots only join alphanumerics, so separators never lead, trail, double up or meet.
const description = String.raw`[a-z0-9]+(?:\.[a-z0-9]+)*(?:-[a-z0-9]+(?:\.[a-z0-9]+)*)*`;
const conventionalBranchRegex = new RegExp(`^(?:${trunkBranches.join('|')}|(?:${types.join('|')})/${description})$`);

/**
 * Finds the actual git directory. Handles standard .git folders and worktree .git files.
 * @returns Current git directory.
 */
function getGitDir(): string {
  let currentDir = process.cwd();

  while (currentDir !== parse(currentDir).root) {
    const dotGitPath = join(currentDir, '.git');

    if (existsSync(dotGitPath)) {
      const stats = lstatSync(dotGitPath);
      if (stats.isFile()) {
        const content = readFileSync(dotGitPath, 'utf-8');
        const match = /^gitdir:\s+(.*)$/m.exec(content);
        if (match?.[1]) {
          const gitDir = match[1].trim();
          // If worktree path is relative, resolve it relative to the .git file location.
          return isAbsolute(gitDir) ? gitDir : resolve(currentDir, gitDir);
        }
      }
      return dotGitPath;
    }
    currentDir = dirname(currentDir);
  }

  process.stderr.write('Error: Not a git repository (no .git found up the tree).\n');
  process.exit(1);
}

/**
 * Reads the current branch name from the filesystem.
 * @returns Current branch name.
 */
function getCurrentBranch(): string {
  try {
    const gitDir = getGitDir();
    const headPath = join(gitDir, 'HEAD');

    if (!existsSync(headPath)) throw new Error(`HEAD not found at ${headPath}`);

    const headContent = readFileSync(headPath, 'utf-8').trim();
    if (headContent.startsWith('ref: ')) return headContent.replace('ref: refs/heads/', '');

    return headContent;
  } catch (error) {
    process.stderr.write(`Error reading branch: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}

/**
 * Ensures the current branch name follows a naming convention and subsequent checks.
 * Exits with code 1 if the branch name is invalid.
 */
function main() {
  const branch = getCurrentBranch();

  if (conventionalBranchRegex.test(branch)) {
    process.stdout.write(`Branch name '${branch}' is valid.\n`);
    process.exit(0);
  } else {
    process.stderr.write(`
Error: Invalid branch name '${branch}'.

This project enforces Conventional Branches.
See: https://conventionalbranch.org/
Example: feature/login-page or bugfix/ticket-123

Rename your current branch with:
git branch -m <type>/<description>
`);
    process.exit(1);
  }
}

main();
