import type { LdcRenderPackageManifest, LdcRenderPackageSource } from 'layout-dsl-core/browser';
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

function sanitizedTemplate(
  source: string,
  packageFiles: Map<string, string | Uint8Array>,
  templatePath: string,
): DocumentFragment {
  const parsed = new DOMParser().parseFromString(source, 'text/html');
  const fragment = document.createDocumentFragment();
  const allowedTemplateTags = new Set([
    'a',
    'article',
    'aside',
    'b',
    'blockquote',
    'br',
    'button',
    'code',
    'div',
    'em',
    'footer',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'header',
    'hr',
    'i',
    'img',
    'label',
    'li',
    'main',
    'ol',
    'p',
    'section',
    'small',
    'span',
    'strong',
    'ul',
  ]);
  const copyChildren = (from: ParentNode, to: ParentNode): void => {
    for (const child of from.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(child.textContent ?? ''));
        continue;
      }
      if (
        !(child instanceof HTMLElement) ||
        !allowedTemplateTags.has(child.tagName.toLowerCase())
      ) {
        continue;
      }
      const copy = document.createElement(child.tagName.toLowerCase());
      for (const attribute of [...child.attributes]) {
        const name = attribute.name.toLowerCase();
        const value = attribute.value;
        if (
          name === 'class' ||
          name === 'id' ||
          name === 'title' ||
          name === 'role' ||
          name.startsWith('aria-') ||
          name === 'data-crp-prop' ||
          name === 'data-crp-style' ||
          name === 'data-crp-class' ||
          name === 'data-crp-attr' ||
          name === 'data-crp-slot' ||
          name === 'data-crp-children' ||
          name === 'alt' ||
          name === 'width' ||
          name === 'height'
        ) {
          copy.setAttribute(name, value);
        } else if (
          name === 'type' &&
          child.tagName.toLowerCase() === 'button' &&
          value === 'button'
        ) {
          copy.setAttribute(name, value);
        } else if (name === 'src') {
          const assetPath = packageAssetPath(value, templatePath);
          const url = assetPath ? assetDataUrl(packageFiles.get(assetPath), assetPath) : undefined;
          if (url) copy.setAttribute('src', url);
        } else if (name === 'href' && value.startsWith('#')) {
          copy.setAttribute(name, value);
        }
      }
      to.appendChild(copy);
      copyChildren(child, copy);
    }
  };
  copyChildren(parsed.body, fragment);
  return fragment;
}

function packageStyles(
  manifest: LdcRenderPackageManifest,
  source: LdcRenderPackageSource,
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

function applyBoundClasses(
  target: HTMLElement,
  props: Record<string, unknown>,
  names: string,
): void {
  for (const name of names.split(/\s+/).filter(Boolean)) {
    const value = props[name];
    if (typeof value === 'boolean') {
      target.classList.toggle(`is-${name}`, value);
      target.classList.toggle(`is-not-${name}`, !value);
      continue;
    }
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const classPrefix = `${name}--`;
    for (const existingClass of [...target.classList]) {
      if (existingClass.startsWith(classPrefix)) target.classList.remove(existingClass);
    }
    const safeValue = String(value);
    if (/^[a-z\d_-]+$/i.test(safeValue)) target.classList.add(`${classPrefix}${safeValue}`);
  }
}

function applyBoundAttributes(
  target: HTMLElement,
  props: Record<string, unknown>,
  names: string,
): void {
  const allowedAttributes = new Set(['checked', 'disabled', 'hidden', 'readonly', 'required']);
  for (const name of names.split(/\s+/).filter(Boolean)) {
    if (!allowedAttributes.has(name)) continue;
    if (props[name] === true) target.setAttribute(name, '');
    else target.removeAttribute(name);
  }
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

export {
  applyBoundAttributes,
  applyBoundClasses,
  applyComponentLayout,
  applySafeStyle,
  packageStyles,
  packageText,
  sanitizedTemplate,
};
