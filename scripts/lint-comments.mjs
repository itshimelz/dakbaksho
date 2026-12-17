import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ALLOWED_PATTERNS = [
  /^\s*(?:\/\/|\/\*+)\s*SPDX-License-Identifier:/i,
  /^\s*(?:\/\/|\/\*+)\s*Copyright\b/i,
  /^\s*(?:\/\/|\/\*+)\s*Licensed under\b/i,
  /^\s*\/\/\/\s*<reference\b/,
  /^\s*(?:\/\/|\/\*+)\s*@ts-(?:expect-error|ignore|nocheck|check)\b/,
  /^\s*(?:\/\/|\/\*+)\s*eslint(?:-disable(?:-next-line|-line)?|-enable)?\b/,
  /^\s*(?:\/\/|\/\*+)\s*(?:biome-ignore|prettier-ignore|istanbul ignore|v8 ignore|c8 ignore|webpackChunkName|vite-ignore)\b/,
  /^\s*(?:\/\/|\/\*+)\s*EXTERNAL:/,
];

function isAllowedComment(rawComment) {
  return ALLOWED_PATTERNS.some((pattern) => pattern.test(rawComment));
}

function collectSourceFiles(rootDir) {
  const targets = [];
  for (const name of ['drizzle.config.ts', 'next.config.ts', 'open-next.config.ts']) {
    const full = path.join(rootDir, name);
    if (fs.existsSync(full)) targets.push(full);
  }
  const srcDir = path.join(rootDir, 'src');
  if (fs.existsSync(srcDir)) {
    const stack = [srcDir];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
          targets.push(full);
        }
      }
    }
  }
  return targets.sort();
}

function collectCommentRanges(sourceFile) {
  const sourceText = sourceFile.getFullText();
  const seen = new Map();

  function record(ranges) {
    if (!ranges) return;
    for (const r of ranges) {
      if (!seen.has(r.pos)) {
        seen.set(r.pos, r);
      }
    }
  }

  function visit(node) {
    record(ts.getLeadingCommentRanges(sourceText, node.pos));
    record(ts.getTrailingCommentRanges(sourceText, node.end));
    for (const child of node.getChildren(sourceFile)) {
      visit(child);
    }
  }

  visit(sourceFile);
  return Array.from(seen.values()).sort((a, b) => a.pos - b.pos);
}

function scanFileComments(filePath) {
  const sourceText = fs.readFileSync(filePath, 'utf8');
  const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, scriptKind);
  const ranges = collectCommentRanges(sourceFile);

  const violations = [];
  for (const r of ranges) {
    const text = sourceText.slice(r.pos, r.end);
    if (!isAllowedComment(text)) {
      const { line, character } = sourceFile.getLineAndCharacterOfPosition(r.pos);
      const preview = text.replace(/\s+/g, ' ').slice(0, 90);
      violations.push({
        file: path.relative(process.cwd(), filePath),
        line: line + 1,
        col: character + 1,
        preview,
      });
    }
  }
  return violations;
}

const files = collectSourceFiles(process.cwd());
const allViolations = files.flatMap(scanFileComments);

if (allViolations.length > 0) {
  for (const v of allViolations) {
    console.error(`${v.file}:${v.line}:${v.col} Disallowed comment: ${v.preview}`);
  }
  console.error(
    `\nFound ${allViolations.length} disallowed comment(s). Delete redundant comments, replace rule/hack comments with stronger types/APIs, or prefix genuine external constraints with "// EXTERNAL:".`
  );
  process.exit(1);
}

console.log(`lint-comments: OK (${files.length} files checked, 0 disallowed comments)`);
