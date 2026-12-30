import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

const root = path.resolve('src');
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : /\.tsx?$/.test(file) ? [file] : [];
  });
}
const sources = files(root);

test('composition and component sizes stay bounded without hiding domain logic in App', () => {
  const nonblank = (file) => fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() && !line.trim().startsWith('//')).length;
  assert.ok(nonblank('src/App.tsx') <= 150, 'App must remain composition-only and <=150 logical lines');
  assert.ok(nonblank('src/app/PortalPages.tsx') <= 300, 'Page wiring must remain <=300 logical lines');
  for (const file of sources.filter((file) => file.includes('/features/') && file.endsWith('.tsx'))) {
    assert.ok(fs.readFileSync(file, 'utf8').split('\n').length <= 500, `${path.relative(root, file)} exceeds 500 physical lines`);
  }
  for (const file of sources.filter((file) => file.includes('/features/'))) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /from ['"][^'"]*\/lib\/(?:supabase|r2)['"]/, `${file} must use an operation boundary, not a transport module`);
    assert.doesNotMatch(text, /\.from\(['"](?:patients|therapy_sessions|profiles|patient_payments)['"]\)/);
    assert.doesNotMatch(text, /as any\b|as unknown as\b/);
  }
});

test('runtime imports remain acyclic and no feature imports the application root', () => {
  const graph = new Map();
  for (const file of sources) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const imports = source.statements.flatMap((statement) => {
      if ((!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) || !statement.moduleSpecifier || statement.isTypeOnly || statement.importClause?.isTypeOnly) return [];
      if (ts.isImportDeclaration(statement) && statement.importClause?.namedBindings?.elements?.every((element) => element.isTypeOnly)) return [];
      const target = statement.moduleSpecifier.text;
      if (!target.startsWith('.')) return [];
      const candidate = path.resolve(path.dirname(file), target);
      const resolved = [`${candidate}.ts`, `${candidate}.tsx`, path.join(candidate, 'index.ts')].find((candidate) => fs.existsSync(candidate));
      if (file.includes('/features/')) assert.notEqual(resolved, path.join(root, 'App.tsx'));
      return resolved ? [resolved] : [];
    });
    graph.set(file, imports);
  }
  const visited = new Set();
  const active = new Set();
  const visit = (file) => {
    assert.ok(!active.has(file), `Import cycle includes ${path.relative(root, file)}`);
    if (visited.has(file)) return;
    active.add(file);
    (graph.get(file) ?? []).forEach(visit);
    active.delete(file);
    visited.add(file);
  };
  sources.forEach(visit);
});
