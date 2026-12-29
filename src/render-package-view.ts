import type {
  RenderPackageManifest,
  RenderPackageSource,
  TemplatePart,
} from 'layout-dsl-core/render-package/browser';
import {
  directCrpProperty,
  evaluateConditionExpression,
  isSafeRuntimeUrl,
  isTruthy,
  parseConditionTemplate,
  parseLoopExpression,
  parseTemplateParts,
  resolveValuePath,
  toKebabCase,
} from 'layout-dsl-core/render-package/browser';
import type { LdcNode } from './project-model.js';
import { isRecord } from './project-model.js';

function packageAssetPath(path: string, relativeTo: string): string | undefined {
  const parts = relativeTo.split('/').slice(0, -1);
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return undefined;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function packageText(content: string | Uint8Array | undefined): string | undefined {
  if (typeof content === 'string') return content;
  if (content instanceof Uint8Array) return new TextDecoder().decode(content);
  return undefined;
}

function assetDataUrl(
  content: string | Uint8Array | undefined,
  assetPath: string,
): string | undefined {
  if (content === undefined) return undefined;
  const extension = assetPath.split('.').pop()?.toLowerCase();
  const mimeType =
    extension === 'svg'
      ? 'image/svg+xml'
      : extension === 'jpg' || extension === 'jpeg'
        ? 'image/jpeg'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'gif'
            ? 'image/gif'
            : extension === 'woff'
              ? 'font/woff'
              : extension === 'woff2'
                ? 'font/woff2'
                : 'image/png';
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

function packageStyles(
  manifest: RenderPackageManifest,
  source: RenderPackageSource,
  variantName: string,
): string {
  const variant = manifest.variants[variantName];
  if (!variant) return '';
  const files = new Map(source.files.map(({ path, content }) => [path, content]));
  return variant.styles
    .map((stylePath) => {
      const content = packageText(files.get(stylePath));
      if (content === undefined) return '';
      return content.replace(
        /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,
        (match, _quote: string, resource: string) => {
          if (resource.startsWith('#')) return match;
          const assetPath = packageAssetPath(resource, stylePath);
          const url = assetPath ? assetDataUrl(files.get(assetPath), assetPath) : undefined;
          return url ? `url("${url}")` : 'none';
        },
      );
    })
    .join('\n');
}

const safeStyleProperties: Record<string, string> = {
  alignSelf: 'align-self',
  background: 'background-color',
  backgroundColor: 'background-color',
  border: 'border',
  borderRadius: 'border-radius',
  color: 'color',
  display: 'display',
  flex: 'flex',
  flexGrow: 'flex-grow',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  gridColumn: 'grid-column',
  height: 'height',
  justifySelf: 'justify-self',
  margin: 'margin',
  maxHeight: 'max-height',
  maxWidth: 'max-width',
  minHeight: 'min-height',
  minWidth: 'min-width',
  padding: 'padding',
  textAlign: 'text-align',
  width: 'width',
};

function applySafeStyle(target: HTMLElement, property: string, value: unknown): void {
  const cssProperty = safeStyleProperties[property];
  if (
    !cssProperty ||
    (typeof value !== 'string' && typeof value !== 'number') ||
    /url\s*\(|expression|[;{}]/i.test(String(value))
  ) {
    return;
  }
  target.style.setProperty(cssProperty, String(value));
}

function applyComponentLayout(container: HTMLElement, node: LdcNode): void {
  const props = isRecord(node.props) ? node.props : {};
  const gapValue = props.gutter ?? props.size;
  const namedGaps: Record<string, string> = { small: '8px', middle: '16px', large: '24px' };
  const gap =
    typeof gapValue === 'number' && Number.isFinite(gapValue)
      ? `${gapValue}px`
      : typeof gapValue === 'string' && Object.hasOwn(namedGaps, gapValue.trim())
        ? namedGaps[gapValue.trim()]
        : typeof gapValue === 'string' &&
            /^\s*\d+(?:\.\d+)?(?:px|rem|em|%)?(?:\s*,\s*\d+(?:\.\d+)?(?:px|rem|em|%)?)?\s*$/.test(
              gapValue,
            )
          ? gapValue
              .split(',')
              .map((part) => {
                const value = part.trim();
                return /^\d/.test(value) && !/[a-z%]/i.test(value) ? `${value}px` : value;
              })
              .join(' ')
          : undefined;
  if (node.type === 'Row' || node.type === 'Space') {
    container.style.display = 'flex';
    container.style.flexDirection = props.direction === 'column' ? 'column' : 'row';
    container.style.flexWrap = props.wrap === false ? 'nowrap' : 'wrap';
    if (gap) container.style.gap = gap;
    if (typeof props.justify === 'string') container.style.justifyContent = props.justify;
    if (typeof props.align === 'string') container.style.alignItems = props.align;
  } else if (node.type === 'Grid') {
    const columns =
      typeof props.columns === 'number' && Number.isInteger(props.columns)
        ? Math.max(1, Math.min(4, props.columns))
        : 2;
    container.style.display = 'grid';
    container.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    if (gap) container.style.gap = gap;
    if (typeof props.justify === 'string') container.style.justifyContent = props.justify;
    if (typeof props.align === 'string') container.style.alignItems = props.align;
  } else if (node.type === 'Col' && typeof props.span === 'number') {
    const span = Math.max(1, Math.min(12, Math.trunc(props.span)));
    const offset =
      typeof props.offset === 'number' ? Math.max(0, Math.min(11, Math.trunc(props.offset))) : 0;
    container.style.gridColumn = `${offset + 1} / span ${span}`;
  }

  const styles = isRecord(props.style) ? props.style : {};
  for (const [property, value] of Object.entries(styles)) {
    applySafeStyle(container, property, value);
  }
}

type ScopeFrame = { variable: string; value: unknown; index: number };

const forbiddenTemplateTags = new Set([
  'applet',
  'base',
  'embed',
  'foreignobject',
  'frame',
  'frameset',
  'iframe',
  'link',
  'math',
  'meta',
  'noscript',
  'object',
  'portal',
  'script',
  'style',
  'svg',
]);

const booleanTemplateAttributes = new Set([
  'checked',
  'disabled',
  'hidden',
  'multiple',
  'readonly',
  'required',
  'selected',
]);

const safeTemplateAttributes = new Set([
  'accept',
  'alt',
  'autocomplete',
  'checked',
  'cols',
  'colspan',
  'disabled',
  'for',
  'height',
  'hidden',
  'href',
  'id',
  'inputmode',
  'max',
  'maxlength',
  'min',
  'minlength',
  'multiple',
  'name',
  'placeholder',
  'readonly',
  'required',
  'role',
  'rows',
  'rowspan',
  'scope',
  'selected',
  'size',
  'slot',
  'span',
  'src',
  'step',
  'tabindex',
  'title',
  'type',
  'value',
  'width',
  'wrap',
]);

function templateText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : '';
}

function templateRootResolver(
  props: Record<string, unknown>,
  frames: readonly ScopeFrame[],
): (root: string) => unknown {
  return (root) => {
    if (root === 'crp') return props;
    if (root === 'index') return frames[frames.length - 1]?.index;
    for (let index = frames.length - 1; index >= 0; index -= 1) {
      if (frames[index]?.variable === root) return frames[index]?.value;
    }
    return undefined;
  };
}

function templatePartsText(
  parts: readonly TemplatePart[],
  resolveRoot: (root: string) => unknown,
): string {
  let text = '';
  for (const part of parts) {
    text +=
      part.kind === 'text' ? part.value : templateText(resolveValuePath(part.path, resolveRoot));
  }
  return text;
}

function templateClassTokens(
  parts: readonly TemplatePart[],
  resolveRoot: (root: string) => unknown,
): string[] {
  const tokens = new Set<string>();
  for (const part of parts) {
    if (part.kind === 'text') {
      for (const token of part.value.split(/\s+/)) {
        if (token) tokens.add(token);
      }
      continue;
    }
    const property = directCrpProperty(part.path);
    if (!property) continue;
    const value = resolveValuePath(part.path, resolveRoot);
    if (typeof value === 'boolean') {
      if (value) tokens.add(toKebabCase(property));
    } else if (typeof value === 'string' || typeof value === 'number') {
      const text = String(value);
      if (/^[a-z0-9_-]+$/i.test(text)) tokens.add(`${property}--${text}`);
    }
  }
  return [...tokens];
}

function renderCrpElement(
  source: HTMLElement,
  parent: Node,
  frames: readonly ScopeFrame[],
  props: Record<string, unknown>,
  packageFiles: Map<string, string | Uint8Array>,
  templatePath: string,
): void {
  const tagName = source.tagName.toLowerCase();
  if (forbiddenTemplateTags.has(tagName) || tagName === 'template') return;
  const resolveRoot = templateRootResolver(props, frames);
  const target = document.createElement(tagName);

  for (const attribute of [...source.attributes]) {
    const name = attribute.name.toLowerCase();
    if (
      name === 'crp-if' ||
      name === 'crp-else-if' ||
      name === 'crp-else' ||
      name === 'crp-each' ||
      name.startsWith('data-crp-')
    ) {
      continue;
    }
    if (name === 'class') {
      const parsed = parseTemplateParts(attribute.value);
      if (!parsed.ok) continue;
      const tokens = templateClassTokens(parsed.value, resolveRoot);
      if (tokens.length > 0) target.setAttribute('class', tokens.join(' '));
      continue;
    }
    if (name === 'style') {
      const parsed = parseTemplateParts(attribute.value);
      const single = parsed.ok && parsed.value.length === 1 ? parsed.value[0] : undefined;
      if (single?.kind !== 'path' || directCrpProperty(single.path) !== 'style') continue;
      const styles = resolveValuePath(single.path, resolveRoot);
      if (!isRecord(styles)) continue;
      for (const [property, value] of Object.entries(styles)) {
        applySafeStyle(target, property, value);
      }
      continue;
    }
    if (
      !safeTemplateAttributes.has(name) &&
      !name.startsWith('aria-') &&
      !name.startsWith('data-')
    ) {
      continue;
    }
    const parsed = parseTemplateParts(attribute.value);
    if (!parsed.ok) continue;
    if (booleanTemplateAttributes.has(name)) {
      const single = parsed.value.length === 1 ? parsed.value[0] : undefined;
      if (single?.kind === 'path') {
        if (isTruthy(resolveValuePath(single.path, resolveRoot))) target.setAttribute(name, '');
        else target.removeAttribute(name);
        continue;
      }
    }
    if (name === 'src' || name === 'href') {
      const hasPath = parsed.value.some((part) => part.kind === 'path');
      if (hasPath) {
        const value = templatePartsText(parsed.value, resolveRoot);
        if (isSafeRuntimeUrl(value)) target.setAttribute(name, value);
        continue;
      }
      const value = templatePartsText(parsed.value, resolveRoot);
      if (value.startsWith('#')) {
        target.setAttribute(name, value);
        continue;
      }
      const assetPath = packageAssetPath(value, templatePath);
      const url = assetPath ? assetDataUrl(packageFiles.get(assetPath), assetPath) : undefined;
      if (url) target.setAttribute(name, url);
      continue;
    }
    target.setAttribute(name, templatePartsText(parsed.value, resolveRoot));
  }

  parent.appendChild(target);
  renderCrpNodes(source.childNodes, target, frames, props, packageFiles, templatePath);
}

function renderCrpNodes(
  sourceNodes: NodeListOf<ChildNode>,
  parent: Node,
  frames: readonly ScopeFrame[],
  props: Record<string, unknown>,
  packageFiles: Map<string, string | Uint8Array>,
  templatePath: string,
): void {
  const nodes = [...sourceNodes];
  const resolveRoot = templateRootResolver(props, frames);
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (!node) continue;
    if (node.nodeType === Node.TEXT_NODE) {
      const parsed = parseTemplateParts(node.textContent ?? '');
      if (!parsed.ok) continue;
      parent.appendChild(document.createTextNode(templatePartsText(parsed.value, resolveRoot)));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || !(node instanceof HTMLElement)) continue;
    if (node instanceof HTMLTemplateElement) {
      const each = node.getAttribute('crp-each');
      if (!each) continue;
      const parsed = parseLoopExpression(each);
      if (!parsed.ok) continue;
      const values = resolveValuePath(parsed.value.path, resolveRoot);
      if (!Array.isArray(values)) continue;
      const variable = parsed.value.alias ?? 'item';
      for (let itemIndex = 0; itemIndex < values.length; itemIndex += 1) {
        const itemFrames = [...frames, { variable, value: values[itemIndex], index: itemIndex }];
        renderCrpNodes(
          node.content.childNodes,
          parent,
          itemFrames,
          props,
          packageFiles,
          templatePath,
        );
      }
      continue;
    }
    if (node.hasAttribute('crp-if')) {
      const chain: HTMLElement[] = [node];
      let scan = index + 1;
      while (scan < nodes.length) {
        let candidateIndex = scan;
        while (candidateIndex < nodes.length) {
          const candidate = nodes[candidateIndex];
          if (candidate?.nodeType === Node.COMMENT_NODE) {
            candidateIndex += 1;
            continue;
          }
          if (
            candidate?.nodeType === Node.TEXT_NODE &&
            (candidate.textContent ?? '').trim() === ''
          ) {
            candidateIndex += 1;
            continue;
          }
          break;
        }
        const candidate = nodes[candidateIndex];
        if (
          !(candidate instanceof HTMLElement) ||
          (!candidate.hasAttribute('crp-else-if') && !candidate.hasAttribute('crp-else'))
        ) {
          break;
        }
        chain.push(candidate);
        scan = candidateIndex + 1;
      }
      let selected: HTMLElement | undefined;
      for (const candidate of chain) {
        const condition = candidate.getAttribute('crp-if') ?? candidate.getAttribute('crp-else-if');
        if (condition === null) {
          selected = candidate;
          break;
        }
        const parsed = parseConditionTemplate(condition);
        if (parsed.ok && isTruthy(evaluateConditionExpression(parsed.value, resolveRoot))) {
          selected = candidate;
          break;
        }
      }
      if (selected) {
        renderCrpElement(selected, parent, frames, props, packageFiles, templatePath);
      }
      index = scan - 1;
      continue;
    }
    if (node.hasAttribute('crp-else-if') || node.hasAttribute('crp-else')) continue;
    renderCrpElement(node, parent, frames, props, packageFiles, templatePath);
  }
}

function renderCrpTemplate(
  source: string,
  packageFiles: Map<string, string | Uint8Array>,
  templatePath: string,
  props: Record<string, unknown>,
): DocumentFragment {
  const parsed = new DOMParser().parseFromString(source, 'text/html');
  const fragment = document.createDocumentFragment();
  const frames: ScopeFrame[] = [];
  renderCrpNodes(parsed.body.childNodes, fragment, frames, props, packageFiles, templatePath);
  return fragment;
}

export { applyComponentLayout, applySafeStyle, packageStyles, packageText, renderCrpTemplate };
