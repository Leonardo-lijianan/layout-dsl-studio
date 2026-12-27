import type { PathSegment } from './project-model.js';

function requireElement<T extends Element>(element: T | null, label: string): T {
  if (!element) throw new Error(`Editor element not found: ${label}`);
  return element;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pathKey(path: readonly PathSegment[]): string {
  return JSON.stringify(path);
}

function parsePath(value: string | undefined): PathSegment[] | undefined {
  if (!value) return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) &&
      parsed.every((part) => typeof part === 'string' || typeof part === 'number')
      ? (parsed as PathSegment[])
      : undefined;
  } catch {
    return undefined;
  }
}

export { element, parsePath, pathKey, requireElement };
