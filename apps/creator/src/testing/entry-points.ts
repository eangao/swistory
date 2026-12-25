import ts from "typescript";

// Finds what a browser can reach in a source file, for gate-coverage.test.ts. It reads the syntax
// tree, so a call in a comment or a string does not count.

/** A page, one method of a route handler, or one server action. `calls`: what it awaits itself. */
export type EntryPoint = {
  file: string;
  name: string;
  kind: "page" | "route" | "action";
  calls: Set<string>;
};

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

function isServerDirective(node: ts.Node | undefined): boolean {
  if (!node || !ts.isExpressionStatement(node)) return false;
  return ts.isStringLiteral(node.expression) && node.expression.text === "use server";
}

function kindOf(file: string, source: ts.SourceFile): EntryPoint["kind"] | null {
  if (isServerDirective(source.statements[0])) return "action";
  if (/^app\/(.+\/)?page\.tsx?$/.test(file)) return "page";
  if (/^app\/(.+\/)?route\.tsx?$/.test(file)) return "route";
  return null;
}

/** The functions called under an `await` in this function's own body, not in one nested in it. */
function awaitedCalls(node: ts.Node | undefined): Set<string> {
  const calls = new Set<string>();
  const visit = (child: ts.Node, awaited: boolean) => {
    if (ts.isFunctionLike(child)) return;
    if (awaited && ts.isCallExpression(child) && ts.isIdentifier(child.expression)) {
      calls.add(child.expression.text);
    }
    ts.forEachChild(child, (next) => visit(next, awaited || ts.isAwaitExpression(child)));
  };
  if (node && ts.isFunctionLike(node)) ts.forEachChild(node, (child) => visit(child, false));
  return calls;
}

/** Every exported value by name. Undefined for one this file does not hold, so it fails the check. */
function exportedValues(source: ts.SourceFile): Map<string, ts.Node | undefined> {
  const locals = new Map<string, ts.Node | undefined>();
  const exported = new Map<string, ts.Node | undefined>();
  const has = (node: ts.Node, kind: ts.SyntaxKind) =>
    ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);

  for (const statement of source.statements) {
    const isExported = has(statement, ts.SyntaxKind.ExportKeyword);
    if (ts.isFunctionDeclaration(statement)) {
      const name = statement.name?.text ?? "default";
      locals.set(name, statement);
      if (isExported) exported.set(has(statement, ts.SyntaxKind.DefaultKeyword) ? "default" : name, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        locals.set(name.getText(source), initializer);
        if (isExported) exported.set(name.getText(source), initializer);
      }
    }
  }

  for (const statement of source.statements) {
    if (ts.isExportAssignment(statement)) {
      const { expression } = statement;
      exported.set("default", ts.isIdentifier(expression) ? locals.get(expression.text) : expression);
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const { exportClause, moduleSpecifier } = statement;
      if (!exportClause || ts.isNamespaceExport(exportClause)) {
        exported.set("*", undefined);
        continue;
      }
      for (const { name, propertyName, isTypeOnly } of exportClause.elements) {
        if (isTypeOnly) continue;
        exported.set(name.text, moduleSpecifier ? undefined : locals.get((propertyName ?? name).text));
      }
    }
  }
  return exported;
}

/** `file` is the path from src/. Empty for a file that is no page, route handler, or action file. */
export function entryPoints(file: string, text: string): EntryPoint[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const kind = kindOf(file, source);
  if (!kind) return [];

  const exported = exportedValues(source);
  // A page is always checked, even when its default export is written in a way not seen here.
  if (kind === "page") return [{ file, name: "default", kind, calls: awaitedCalls(exported.get("default")) }];

  // `export *` and `export const { GET } = ...` stay in: they may hold a method.
  return [...exported]
    .filter(([name]) => kind === "action" || METHODS.includes(name) || !/^\w+$/.test(name))
    .map(([name, node]) => ({ file, name, kind, calls: awaitedCalls(node) }));
}

/**
 * Where a "use server" directive stands anywhere but first in its file, as `file:line`. Such an
 * action is one `entryPoints` does not see, so actions live in *-actions.ts files only.
 */
export function strayServerDirectives(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (node !== source.statements[0] && isServerDirective(node)) {
      found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
