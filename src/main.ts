import type { Issue } from 'any-dsl-core/browser';
import { parseYamlSource } from 'any-dsl-core/browser';
import { validateLdcProjectSource } from 'layout-dsl-core/browser';
import type { RenderPackageSource } from 'layout-dsl-core/render-package/browser';
import { bundledComponentCatalogs, bundledSpecs, exampleProject } from './assets.js';
import type { TypeNode } from './editor-catalog.js';
import {
  componentDefinitions,
  definitionsByType,
  isRenderPackageManifest,
  renderPackageFiles,
  renderPackageKey,
  renderPackageSources,
  renderPackages,
} from './editor-catalog.js';
import { element, parsePath, pathKey, requireElement } from './editor-dom.js';
import type { PropertyField } from './inspector-model.js';
import {
  arrayItemSchema,
  componentPropertyFields,
  createTableRow,
  displayLabel,
  getUiHints,
  objectSchemaFields,
  resolveTypeNode,
  tableColumnNames,
  tagValueLabel,
} from './inspector-model.js';
import type {
  ComponentDefinition,
  LdcNode,
  PathSegment,
  ProjectDocument,
} from './project-model.js';
import {
  addSequenceItem,
  createComponentNode,
  insertSequenceItem,
  isLdcNode,
  isRecord,
  moveSequenceItem,
  parseProject,
  readProject,
  removeSequenceItem,
  removeValue,
  serializeProject,
  updateValue,
  valueAtPath,
} from './project-model.js';
import {
  applyComponentLayout,
  packageStyles,
  packageText,
  renderCrpTemplate,
} from './render-package-view.js';
import './styles.css';

const root = requireElement(document.querySelector<HTMLDivElement>('#app'), '#app');

root.innerHTML = `
  <header class="topbar">
    <div class="brand"><span class="brand-mark">L</span><div><strong>Layout DSL Studio</strong><small>Visual DSL workbench</small></div></div>
    <div class="toolbar">
      <label class="button secondary">打开 YAML<input id="file-input" type="file" accept=".yaml,.yml"></label>
      <label class="button secondary">导入渲染包<input id="render-package-input" type="file" multiple></label>
      <button id="export-button" class="button secondary" title="保存 YAML (Ctrl+S)">保存 YAML</button>
      <button id="validate-button" class="button primary">校验项目</button>
      <button class="button secondary panel-toggle" type="button" data-panel-toggle="structure-panel" aria-controls="structure-panel" aria-pressed="false">结构</button>
      <button class="button secondary panel-toggle" type="button" data-panel-toggle="diagnostics-panel" aria-controls="diagnostics-panel" aria-pressed="false">校验</button>
      <span id="file-name" class="file-name"></span>
    </div>
  </header>
  <main class="workbench">
    <aside class="left-panel panel structure-hidden">
      <section class="palette-section">
        <div class="panel-heading"><div><span class="eyebrow">BUILD</span><h2>组件</h2></div><span id="component-count" class="count-badge"></span></div>
        <div id="palette" class="palette-list"></div>
      </section>
      <section id="structure-panel" class="tree-section panel-hidden">
        <div class="panel-heading"><div><span class="eyebrow">STRUCTURE</span><h2>项目结构</h2></div></div>
        <div class="section-tabs">
          <button data-section="layout" class="section-tab active">布局</button>
          <button data-section="overlays" class="section-tab">浮层</button>
        </div>
        <div id="tree" class="tree-list"></div>
        <button id="add-overlay" class="text-button">＋ 添加浮层</button>
      </section>
    </aside>
    <section class="canvas-panel panel">
      <div class="canvas-toolbar">
        <div><span class="eyebrow">CANVAS</span><h2 id="canvas-title">布局画布</h2></div>
        <div class="canvas-actions">
          <div class="canvas-mode-switch" role="group" aria-label="画布模式">
            <button id="mode-edit" class="canvas-mode-button active" type="button" aria-pressed="true">编辑</button>
            <button id="mode-preview" class="canvas-mode-button" type="button" aria-pressed="false">预览</button>
          </div>
          <button id="move-up" class="icon-button" title="上移" aria-label="上移">↑</button>
          <button id="move-down" class="icon-button" title="下移" aria-label="下移">↓</button>
          <button id="delete-node" class="icon-button danger" title="删除所选组件">⌫</button>
        </div>
      </div>
      <div id="canvas" class="canvas"></div>
      <div id="status" class="status-line"></div>
    </section>
    <aside class="right-panel panel">
      <div class="right-tabs" role="tablist" aria-label="右侧面板">
        <button id="inspector-tab" class="right-tab active" type="button" role="tab" aria-selected="true" aria-controls="inspector-panel" data-right-tab="inspector">属性</button>
        <button id="source-tab" class="right-tab" type="button" role="tab" aria-selected="false" aria-controls="source-panel" data-right-tab="source">源码</button>
      </div>
      <section id="inspector-panel" class="inspector-section" role="tabpanel" aria-labelledby="inspector-tab">
        <div class="panel-heading"><div><span class="eyebrow">INSPECTOR</span><h2>属性</h2></div></div>
        <div id="inspector" class="inspector"></div>
      </section>
      <section id="source-panel" class="source-section panel-hidden" role="tabpanel" aria-labelledby="source-tab">
        <div class="panel-heading"><div><span class="eyebrow">SOURCE</span><strong>项目 YAML</strong></div><span class="source-hint">state / actions / dicts / permissions</span></div>
        <div class="source-editor-frame">
          <pre id="source-line-numbers" class="source-line-numbers" aria-hidden="true"></pre>
          <textarea id="source-editor" wrap="off" spellcheck="false" aria-label="项目 YAML 源码"></textarea>
        </div>
        <button id="apply-source" class="button secondary full-width">应用 YAML 修改</button>
      </section>
      <div id="right-resizer" class="right-resizer" role="separator" aria-orientation="vertical" aria-label="调整右侧面板宽度" tabindex="0"></div>
    </aside>
  </main>
  <section id="diagnostics-panel" class="diagnostics panel panel-hidden">
    <div class="panel-heading"><div><span class="eyebrow">VALIDATION</span><h2>校验结果</h2></div><span id="issue-count" class="count-badge">待校验</span></div>
    <div id="issues" class="issues-list"><p class="empty-state">正在校验示例项目…</p></div>
  </section>
`;

const fileInput = requireElement(
  root.querySelector<HTMLInputElement>('#file-input'),
  '#file-input',
);
const renderPackageInput = requireElement(
  root.querySelector<HTMLInputElement>('#render-package-input'),
  '#render-package-input',
);
renderPackageInput.setAttribute('webkitdirectory', '');
const fileNameElement = requireElement(
  root.querySelector<HTMLSpanElement>('#file-name'),
  '#file-name',
);
const sourceEditor = requireElement(
  root.querySelector<HTMLTextAreaElement>('#source-editor'),
  '#source-editor',
);
const sourceLineNumbers = requireElement(
  root.querySelector<HTMLPreElement>('#source-line-numbers'),
  '#source-line-numbers',
);
const sourcePanel = requireElement(
  root.querySelector<HTMLElement>('#source-panel'),
  '#source-panel',
);
const inspectorPanel = requireElement(
  root.querySelector<HTMLElement>('#inspector-panel'),
  '#inspector-panel',
);
const rightTabButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-right-tab]')];
const workbenchElement = requireElement(
  root.querySelector<HTMLElement>('.workbench'),
  '.workbench',
);
const leftPanelElement = requireElement(
  root.querySelector<HTMLElement>('.left-panel'),
  '.left-panel',
);
const rightResizer = requireElement(
  root.querySelector<HTMLDivElement>('#right-resizer'),
  '#right-resizer',
);
const modeEditButton = requireElement(
  root.querySelector<HTMLButtonElement>('#mode-edit'),
  '#mode-edit',
);
const modePreviewButton = requireElement(
  root.querySelector<HTMLButtonElement>('#mode-preview'),
  '#mode-preview',
);
const statusElement = requireElement(root.querySelector<HTMLDivElement>('#status'), '#status');
const issuesElement = requireElement(root.querySelector<HTMLDivElement>('#issues'), '#issues');
const issueCountElement = requireElement(
  root.querySelector<HTMLSpanElement>('#issue-count'),
  '#issue-count',
);
const inspectorElement = requireElement(
  root.querySelector<HTMLDivElement>('#inspector'),
  '#inspector',
);
const treeElement = requireElement(root.querySelector<HTMLDivElement>('#tree'), '#tree');
const canvasElement = requireElement(root.querySelector<HTMLDivElement>('#canvas'), '#canvas');
const paletteElement = requireElement(root.querySelector<HTMLDivElement>('#palette'), '#palette');
const projectTabButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-section]')];

root.querySelectorAll<HTMLButtonElement>('[data-panel-toggle]').forEach((button) => {
  const panelId = button.dataset.panelToggle;
  const panel = requireElement(
    panelId ? root.querySelector<HTMLElement>(`#${panelId}`) : null,
    `#${panelId ?? 'missing-panel'}`,
  );
  button.addEventListener('click', () => {
    const isVisible = panel.classList.toggle('panel-hidden') === false;
    button.setAttribute('aria-pressed', String(isVisible));
    if (panelId === 'structure-panel') {
      panel.closest('.left-panel')?.classList.toggle('structure-hidden', !isVisible);
    }
  });
});

let projectDocument: ProjectDocument = parseProject(exampleProject);
let sourceText = exampleProject;
let fileName = 'example.ldc.yaml';
let activeSection: 'layout' | 'overlays' = 'layout';
let selectedPath: PathSegment[] = ['layout'];
let currentIssues: Issue[] = [];
let sourceDirty = false;
let documentDirty = false;
let stateVersion = 0;
let canvasMode: 'edit' | 'preview' = 'edit';
let draggedComponentType: string | undefined;
let dropHighlight: HTMLElement | null = null;
const DEFAULT_RIGHT_PANEL_WIDTH = 340;
let rightPanelWidth = DEFAULT_RIGHT_PANEL_WIDTH;

function getCurrentNode(path = selectedPath): LdcNode | undefined {
  const value = valueAtPath(readProject(projectDocument), path);
  return isLdcNode(value) ? value : undefined;
}

function status(message: string, isError = false): void {
  statusElement.textContent = message;
  statusElement.classList.toggle('error', isError);
}

function setSourceFromDocument(): void {
  sourceText = serializeProject(projectDocument);
  sourceDirty = false;
  documentDirty = true;
  stateVersion += 1;
  sourceEditor.value = sourceText;
}

function hasUnsavedChanges(): boolean {
  return sourceDirty || documentDirty;
}

function updateDirtyIndicators(): void {
  const dirty = hasUnsavedChanges();
  fileNameElement.textContent = `${fileName}${dirty ? ' *' : ''}`;
  fileNameElement.title = dirty ? '有未保存的修改' : '';
  document.title = `${dirty ? '● ' : ''}Layout DSL Studio`;
}

function updateSourceLineNumbers(): void {
  const lineCount = sourceEditor.value.split('\n').length;
  sourceLineNumbers.textContent = Array.from({ length: lineCount }, (_, index) =>
    String(index + 1),
  ).join('\n');
}

function syncSourceScroll(): void {
  sourceLineNumbers.scrollTop = sourceEditor.scrollTop;
}

function setRightTab(tab: 'inspector' | 'source'): void {
  inspectorPanel.classList.toggle('panel-hidden', tab !== 'inspector');
  sourcePanel.classList.toggle('panel-hidden', tab !== 'source');
  for (const button of rightTabButtons) {
    const active = button.dataset.rightTab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  }
}

function revealSourcePosition(line: number, column: number): void {
  setRightTab('source');

  const lines = sourceEditor.value.split('\n');
  const lineIndex = Math.min(Math.max(line, 1), lines.length) - 1;
  let offset = 0;
  for (let index = 0; index < lineIndex; index += 1) offset += lines[index].length + 1;
  const lineLength = lines[lineIndex]?.length ?? 0;
  offset += Math.min(Math.max(column, 1), lineLength + 1) - 1;

  sourceEditor.focus();
  sourceEditor.setSelectionRange(offset, offset);
  const lineHeight = Number.parseFloat(getComputedStyle(sourceEditor).lineHeight) || 15;
  sourceEditor.scrollTop = Math.max(0, (lineIndex - 2) * lineHeight);
  syncSourceScroll();
}

function applyRightPanelWidth(width: number): void {
  const available = workbenchElement.clientWidth - leftPanelElement.getBoundingClientRect().width;
  const maxWidth = Math.max(280, Math.min(760, available - 320));
  rightPanelWidth = Math.min(Math.max(width, 280), maxWidth);
  workbenchElement.style.setProperty('--right-panel-width', `${rightPanelWidth}px`);
}

function clearDropTarget(): void {
  dropHighlight?.classList.remove('canvas-drop-target');
  dropHighlight = null;
}

function addComponentToSequence(
  type: string,
  sequencePath: PathSegment[],
  insertIndex?: number,
): boolean {
  if (!allowVisualEdit()) return false;
  const definition = definitionsByType.get(type);
  if (!definition) {
    status(`未找到组件定义: ${type}`, true);
    return false;
  }
  if (definition.overlay) {
    status('浮层组件只能作为浮层的根节点添加', true);
    return false;
  }
  const project = readProject(projectDocument);
  const existing = valueAtPath(project, sequencePath);
  const node = createComponentNode(definition, project);
  let index = Array.isArray(existing) ? existing.length : 0;
  if (typeof insertIndex === 'number') {
    if (!Array.isArray(existing)) {
      status('无法在该位置插入组件', true);
      return false;
    }
    index = Math.min(Math.max(insertIndex, 0), existing.length);
    if (!insertSequenceItem(projectDocument, sequencePath, index, node)) {
      status('无法在该位置插入组件', true);
      return false;
    }
  } else {
    addSequenceItem(projectDocument, sequencePath, node);
  }
  selectedPath = [...sequencePath, index];
  activeSection = sequencePath[0] === 'overlays' ? 'overlays' : 'layout';
  setSourceFromDocument();
  validateProject();
  render();
  return true;
}

function canvasRootPath(): PathSegment[] | undefined {
  if (activeSection === 'layout') return ['layout'];
  const project = readProject(projectDocument);
  if (!Array.isArray(project.overlays) || project.overlays.length === 0) return undefined;
  const selectedOverlay = selectedPath[0] === 'overlays' ? selectedPath[1] : undefined;
  const index =
    typeof selectedOverlay === 'number' && project.overlays[selectedOverlay] ? selectedOverlay : 0;
  return ['overlays', index];
}

function resolveDropDestination(event: DragEvent):
  | {
      sequencePath: PathSegment[];
      insertIndex?: number;
      highlight: HTMLElement | null;
    }
  | undefined {
  if (!draggedComponentType) return undefined;
  const target = event.target;
  const targetNode = target instanceof Element ? target.closest<HTMLElement>('.canvas-node') : null;
  const path = parsePath(targetNode?.dataset.nodePath) ?? canvasRootPath();
  if (!path) return undefined;
  const project = readProject(projectDocument);
  const node = valueAtPath(project, path);
  if (!isLdcNode(node)) return undefined;
  const definition = definitionsByType.get(node.type);
  const highlight =
    targetNode ??
    [...canvasElement.querySelectorAll<HTMLElement>('.canvas-node')].find(
      (candidate) => candidate.dataset.nodePath === pathKey(path),
    ) ??
    null;
  if (definition?.capabilities?.container) {
    return { sequencePath: [...path, 'children'], highlight };
  }
  const last = path[path.length - 1];
  if (typeof last !== 'number') return undefined;
  return { sequencePath: path.slice(0, -1), insertIndex: last + 1, highlight };
}

function handleCanvasDragOver(event: DragEvent): void {
  if (!draggedComponentType) return;
  const destination = resolveDropDestination(event);
  if (!destination) {
    clearDropTarget();
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  if (dropHighlight !== destination.highlight) {
    clearDropTarget();
    dropHighlight = destination.highlight;
    dropHighlight?.classList.add('canvas-drop-target');
  }
}

function handleCanvasDrop(event: DragEvent): void {
  const type = draggedComponentType;
  const destination = resolveDropDestination(event);
  draggedComponentType = undefined;
  clearDropTarget();
  if (!type || !destination) return;
  event.preventDefault();
  addComponentToSequence(type, destination.sequencePath, destination.insertIndex);
}

function allowVisualEdit(): boolean {
  if (!sourceDirty) return true;
  status('请先应用 YAML 修改，再进行画布编辑', true);
  return false;
}

function renderPalette(): void {
  paletteElement.replaceChildren();
  const categories = new Map<string, ComponentDefinition[]>();
  for (const definition of componentDefinitions) {
    const groupName = definition.overlay ? '浮层组件' : definition.category;
    const group = categories.get(groupName) ?? [];
    group.push(definition);
    categories.set(groupName, group);
  }

  for (const [category, definitions] of categories) {
    const group = element('div', 'palette-group');
    group.append(element('h3', 'group-label', category));
    for (const definition of definitions) {
      const button = element('button', 'palette-item');
      button.type = 'button';
      button.dataset.componentType = definition.type;
      button.append(element('span', 'component-symbol', definition.type.slice(0, 1)));
      const label = element('span', 'palette-label', definition.label);
      const add = element('span', 'palette-add', '+');
      button.append(label, add);
      button.draggable = definition.overlay !== true;
      if (definition.overlay) {
        button.title = '浮层组件：点击添加到浮层列表';
      }
      button.addEventListener('dragstart', (event) => {
        if (definition.overlay) {
          event.preventDefault();
          return;
        }
        if (!allowVisualEdit()) {
          event.preventDefault();
          return;
        }
        draggedComponentType = definition.type;
        event.dataTransfer?.setData('application/x-layout-dsl-component', definition.type);
        event.dataTransfer?.setData('text/plain', definition.type);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
        button.classList.add('dragging');
      });
      group.append(button);
    }
    paletteElement.append(group);
  }
  requireElement(
    root.querySelector<HTMLElement>('#component-count'),
    '#component-count',
  ).textContent = String(componentDefinitions.length);
}

function appendNodeTree(
  container: HTMLElement,
  value: unknown,
  path: PathSegment[],
  depth: number,
): void {
  if (!isLdcNode(value)) {
    const invalid = element('div', 'tree-node invalid-node', '无效节点');
    invalid.style.paddingLeft = `${12 + depth * 14}px`;
    container.append(invalid);
    return;
  }
  const node = value;
  const entry = element('button', 'tree-node');
  entry.type = 'button';
  entry.dataset.nodePath = pathKey(path);
  entry.style.paddingLeft = `${12 + depth * 14}px`;
  entry.classList.toggle('selected', pathKey(path) === pathKey(selectedPath));
  const definition = definitionsByType.get(node.type);
  entry.append(
    element('span', 'tree-disclosure', hasChildren(node) ? '⌄' : '·'),
    element('span', 'tree-type', definition?.label ?? node.type),
    element('span', 'tree-id', node.id),
  );
  container.append(entry);

  if (Array.isArray(node.children)) {
    node.children.forEach((child, index) => {
      appendNodeTree(container, child, [...path, 'children', index], depth + 1);
    });
  }
  if (node.slots && isRecord(node.slots)) {
    for (const [slotName, slotNodes] of Object.entries(node.slots)) {
      if (!Array.isArray(slotNodes)) continue;
      const slot = element('div', 'slot-label', `slot: ${slotName}`);
      slot.style.paddingLeft = `${28 + depth * 14}px`;
      container.append(slot);
      slotNodes.forEach((child, index) => {
        appendNodeTree(container, child, [...path, 'slots', slotName, index], depth + 1);
      });
    }
  }
}

function hasChildren(node: LdcNode): boolean {
  return Boolean(
    node.children?.length || Object.values(node.slots ?? {}).some((slot) => slot.length),
  );
}

function renderTree(): void {
  treeElement.replaceChildren();
  projectTabButtons.forEach((button) => {
    button.classList.toggle('active', button.dataset.section === activeSection);
  });
  const project = readProject(projectDocument);
  if (activeSection === 'layout') {
    if (isLdcNode(project.layout)) appendNodeTree(treeElement, project.layout, ['layout'], 0);
    else treeElement.append(element('p', 'empty-state', '未找到 layout 节点'));
  } else if (Array.isArray(project.overlays)) {
    project.overlays.forEach((overlay, index) => {
      appendNodeTree(treeElement, overlay, ['overlays', index], 0);
    });
    if (project.overlays.length === 0) {
      treeElement.append(element('p', 'empty-state', '暂无浮层'));
    }
  }
}

function appendCanvasNode(
  container: HTMLElement | DocumentFragment,
  value: unknown,
  path: PathSegment[],
): void {
  if (!isLdcNode(value)) {
    container.append(element('div', 'canvas-node invalid-node', '无效节点'));
    return;
  }
  const node = value;
  const definition = definitionsByType.get(node.type);
  const card = element('div', 'canvas-node');
  card.dataset.nodePath = pathKey(path);
  card.classList.toggle('selected', pathKey(path) === pathKey(selectedPath));
  card.addEventListener('click', (event) => {
    event.stopPropagation();
    selectPath(path);
  });
  const header = element('button', 'canvas-node-header');
  header.type = 'button';
  header.append(
    element('span', 'canvas-node-type', definition?.label ?? node.type),
    element('span', 'canvas-node-id', node.id),
  );
  card.append(header);

  const body = element('div', 'canvas-node-body');
  const props = isRecord(node.props) ? node.props : {};
  const rendererValue = readProject(projectDocument).renderers;
  const selectionMap = isRecord(rendererValue) ? rendererValue : {};
  const selectionValue = selectionMap[node.type];
  const selection = isRecord(selectionValue) ? selectionValue : undefined;
  const packageKey =
    selection && typeof selection.package === 'string' && typeof selection.version === 'string'
      ? renderPackageKey(selection.package, selection.version)
      : undefined;
  const manifest = packageKey ? renderPackages.get(packageKey) : undefined;
  const packageSource = packageKey ? renderPackageFiles.get(packageKey) : undefined;
  const variantName =
    selection && typeof selection.variant === 'string'
      ? selection.variant
      : manifest?.defaultVariant;
  const variant = manifest && variantName ? manifest.variants[variantName] : undefined;
  const files = packageSource
    ? new Map(packageSource.files.map(({ path: filePath, content }) => [filePath, content]))
    : undefined;
  const template = variant && files ? packageText(files.get(variant.template)) : undefined;
  const renderProps: Record<string, unknown> = { ...props };
  if (node.type === 'Table') {
    const rows = Array.isArray(props.rows) ? props.rows : [];
    renderProps.rows = rows;
    renderProps.total = rows.length;
  }

  if (
    manifest &&
    packageSource &&
    files &&
    variant &&
    variantName &&
    template !== undefined &&
    manifest.component.type === node.type
  ) {
    card.classList.add('canvas-node-rendered');
    const renderHost = element('div', 'canvas-render-host');
    const shadow = renderHost.attachShadow({ mode: 'open' });
    const style = element('style');
    style.textContent = `
      :host { display: block; color: #202939; font: 12px/1.5 Inter, ui-sans-serif, system-ui, sans-serif; }
      ${packageStyles(manifest, packageSource, variantName)}
    `;
    shadow.append(style);
    shadow.append(renderCrpTemplate(template, files, variant.template, renderProps));
    if (Array.isArray(node.children)) {
      node.children.forEach((child, index) => {
        appendCanvasNode(renderHost, child, [...path, 'children', index]);
      });
    }
    if (isRecord(node.slots)) {
      for (const [slotName, slotValues] of Object.entries(node.slots)) {
        if (!Array.isArray(slotValues)) continue;
        slotValues.forEach((child, index) => {
          appendCanvasNode(renderHost, child, [...path, 'slots', slotName, index]);
          const renderedChild = renderHost.lastElementChild;
          if (renderedChild instanceof HTMLElement) renderedChild.slot = slotName;
        });
      }
    }
    body.append(renderHost);
  } else {
    const contentText = ['text', 'label', 'title', 'message']
      .map((name) => props[name])
      .filter(
        (item): item is string | number =>
          (typeof item === 'string' && item.trim() !== '') || typeof item === 'number',
      )
      .map(String)
      .join(' · ');
    if (contentText) {
      card.classList.add('canvas-node-content-preview');
      const preview = element('div', 'canvas-node-preview', contentText);
      body.append(preview);
    } else {
      card.classList.add('canvas-node-placeholder');
    }
    const children = element('div', 'canvas-node-children');
    applyComponentLayout(node.type === 'Col' ? card : children, node);
    if (Array.isArray(node.children)) {
      node.children.forEach((child, index) => {
        appendCanvasNode(children, child, [...path, 'children', index]);
      });
    }
    if (node.slots && isRecord(node.slots)) {
      for (const [slotName, slotNodes] of Object.entries(node.slots)) {
        if (!Array.isArray(slotNodes)) continue;
        const slotContainer = element('div', 'canvas-slot');
        slotContainer.append(element('span', 'canvas-slot-label', `slot: ${slotName}`));
        slotNodes.forEach((child, index) => {
          appendCanvasNode(slotContainer, child, [...path, 'slots', slotName, index]);
        });
        children.append(slotContainer);
      }
    }
    const hasChildren =
      (Array.isArray(node.children) && node.children.length > 0) ||
      (isRecord(node.slots) &&
        Object.values(node.slots).some(
          (slotNodes) => Array.isArray(slotNodes) && slotNodes.length > 0,
        ));
    if (!hasChildren && !contentText) card.classList.add('canvas-node-empty');
    body.append(children);
  }
  card.append(body);
  container.append(card);
}

function updateCanvasModeButtons(): void {
  modeEditButton.classList.toggle('active', canvasMode === 'edit');
  modeEditButton.setAttribute('aria-pressed', String(canvasMode === 'edit'));
  modePreviewButton.classList.toggle('active', canvasMode === 'preview');
  modePreviewButton.setAttribute('aria-pressed', String(canvasMode === 'preview'));
}

function setCanvasMode(mode: 'edit' | 'preview'): void {
  canvasMode = mode;
  updateCanvasModeButtons();
  renderCanvas();
  status(mode === 'preview' ? '预览模式' : '编辑模式');
}

function renderCanvas(): void {
  canvasElement.classList.toggle('canvas-edit', canvasMode === 'edit');
  canvasElement.classList.toggle('canvas-preview', canvasMode === 'preview');
  canvasElement.replaceChildren();
  requireElement(root.querySelector<HTMLElement>('#canvas-title'), '#canvas-title').textContent =
    activeSection === 'layout' ? '布局画布' : '浮层画布';
  const project = readProject(projectDocument);
  if (activeSection === 'layout' && isLdcNode(project.layout)) {
    appendCanvasNode(canvasElement, project.layout, ['layout']);
  } else if (activeSection === 'overlays' && Array.isArray(project.overlays)) {
    project.overlays.forEach((overlay, index) => {
      appendCanvasNode(canvasElement, overlay, ['overlays', index]);
    });
  }
  if (canvasElement.childElementCount === 0) {
    canvasElement.append(element('p', 'empty-state', '选择组件或导入项目 YAML 开始编辑'));
  }
}

function tableCellControl(
  path: PathSegment[],
  schema: TypeNode | undefined,
  value: unknown,
  label: string,
): HTMLElement {
  const resolved = schema ? resolveTypeNode(schema) : undefined;
  if (resolved?.type === 'enum' && Array.isArray(resolved.enum)) {
    const control = element('select', 'table-cell-control');
    control.dataset.editPath = pathKey(path);
    control.dataset.valueType = 'string';
    control.setAttribute('aria-label', label);
    const placeholder = element('option', '', '选择…');
    placeholder.value = '';
    control.append(placeholder);
    for (const option of resolved.enum) {
      const choice = element('option', '', String(option));
      choice.value = String(option);
      control.append(choice);
    }
    control.value = value === undefined ? '' : String(value);
    return control;
  }

  const control = element('input', 'table-cell-control');
  control.dataset.editPath = pathKey(path);
  control.setAttribute('aria-label', label);
  if (resolved?.type === 'boolean') {
    control.type = 'checkbox';
    control.checked = typeof value === 'boolean' ? value : false;
    control.dataset.valueType = 'boolean';
  } else if (resolved?.type === 'integer' || resolved?.type === 'number') {
    control.type = 'number';
    control.dataset.valueType = resolved.type;
    control.value = typeof value === 'number' ? String(value) : '';
    if (typeof resolved.minimum === 'number') control.min = String(resolved.minimum);
    if (typeof resolved.maximum === 'number') control.max = String(resolved.maximum);
  } else {
    control.type = 'text';
    control.dataset.valueType = 'string';
    control.value = value === undefined || value === null ? '' : String(value);
  }
  return control;
}

function commitSequenceEdit(): void {
  setSourceFromDocument();
  validateProject();
  render();
}

function appendArrayItem(path: PathSegment[], value: unknown): void {
  if (!allowVisualEdit()) return;
  addSequenceItem(projectDocument, path, value);
  commitSequenceEdit();
}

function removeArrayItem(path: PathSegment[], index: number): void {
  if (!allowVisualEdit()) return;
  if (!removeSequenceItem(projectDocument, [...path, index])) return;
  commitSequenceEdit();
}

function renderTableWidget(
  field: PropertyField,
  value: unknown,
  itemSchema: TypeNode | undefined,
  columns: string[],
): HTMLElement {
  const editor = element('div', 'table-widget');
  const table = element('table', 'editor-table');
  table.style.minWidth = `${Math.max(280, columns.length * 84 + 40)}px`;
  const head = element('thead');
  const headerRow = element('tr');
  for (const column of columns) headerRow.append(element('th', '', column));
  headerRow.append(element('th', 'table-actions-heading', ''));
  head.append(headerRow);
  table.append(head);

  const rows = element('tbody');
  const values = Array.isArray(value) ? value : [];
  const fields = objectSchemaFields(itemSchema) ?? {};
  values.forEach((rowValue, rowIndex) => {
    const row = element('tr');
    const record = isRecord(rowValue) ? rowValue : undefined;
    for (const column of columns) {
      const cell = element('td');
      if (record) {
        cell.append(
          tableCellControl(
            [...field.path, rowIndex, column],
            fields[column],
            record[column],
            `${field.name} ${rowIndex + 1} ${column}`,
          ),
        );
      } else {
        cell.append(element('span', 'table-invalid-value', JSON.stringify(rowValue)));
      }
      row.append(cell);
    }
    const actions = element('td', 'table-row-actions');
    const remove = element('button', 'small-icon-button', '×');
    remove.type = 'button';
    remove.title = '删除此行';
    remove.setAttribute('aria-label', `删除第 ${rowIndex + 1} 行`);
    remove.addEventListener('click', () => removeArrayItem(field.path, rowIndex));
    actions.append(remove);
    row.append(actions);
    rows.append(row);
  });
  table.append(rows);
  editor.append(table);

  const footer = element('div', 'table-widget-footer');
  footer.append(element('span', 'table-row-count', `${values.length} 行`));
  const add = element('button', 'small-action-button', '＋ 添加行');
  add.type = 'button';
  add.addEventListener('click', () => appendArrayItem(field.path, createTableRow(itemSchema)));
  footer.append(add);
  editor.append(footer);
  return editor;
}

function renderTagsWidget(field: PropertyField, value: unknown, options: unknown[]): HTMLElement {
  const editor = element('div', 'tags-widget');
  const selectedValues = Array.isArray(value) ? value : [];
  const optionValues = options.filter(
    (option): option is string | number | boolean =>
      typeof option === 'string' || typeof option === 'number' || typeof option === 'boolean',
  );
  const choices = element('div', 'tag-choices');
  if (optionValues.length > 0) {
    choices.append(element('span', 'tag-widget-caption', '预设操作（点击切换）'));
  }
  for (const option of optionValues) {
    const selected = selectedValues.some((item) => Object.is(item, option));
    const choice = element('button', `tag-choice${selected ? ' selected' : ''}`, String(option));
    choice.type = 'button';
    choice.setAttribute('aria-pressed', String(selected));
    choice.addEventListener('click', () => {
      const current = valueAtPath(readProject(projectDocument), field.path);
      const index = Array.isArray(current)
        ? current.findIndex((item) => Object.is(item, option))
        : -1;
      if (index === -1) appendArrayItem(field.path, option);
      else removeArrayItem(field.path, index);
    });
    choices.append(choice);
  }
  editor.append(choices);

  if (selectedValues.length > 0) {
    const selected = element('div', 'selected-tag-list');
    selected.append(element('span', 'tag-widget-caption', '当前值'));
    selectedValues.forEach((item, index) => {
      const chip = element('span', 'selected-tag');
      const text = tagValueLabel(item);
      chip.append(element('span', '', text));
      const remove = element('button', 'tag-remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `移除 ${text}`);
      remove.addEventListener('click', () => removeArrayItem(field.path, index));
      chip.append(remove);
      selected.append(chip);
    });
    editor.append(selected);
  }
  return editor;
}

function renderColorControl(field: PropertyField, value: unknown): HTMLElement {
  const control = element('div', 'color-control');
  const currentValue = typeof value === 'string' ? value : '';
  const toPickerColor = (color: string): string | undefined => {
    if (/^#[\da-f]{3}$/i.test(color)) {
      return `#${[...color.slice(1)].map((digit) => `${digit}${digit}`).join('')}`;
    }
    return /^#[\da-f]{6}/i.test(color) ? color.slice(0, 7) : undefined;
  };
  const picker = element('input', 'color-picker');
  picker.type = 'color';
  picker.dataset.editPath = pathKey(field.path);
  picker.dataset.valueType = 'string';
  picker.setAttribute('aria-label', `${displayLabel(field.name, field.typeNode)}颜色选择器`);
  picker.value = toPickerColor(currentValue) ?? '#000000';

  const pickerControl = element('label', 'color-swatch-control');
  pickerControl.title = '选择颜色';
  const text = element('input', 'property-control color-value');
  text.type = 'text';
  text.value = currentValue;
  text.placeholder = '#RRGGBB';
  text.dataset.editPath = pathKey(field.path);
  text.dataset.valueType = 'string';
  text.setAttribute('aria-label', `${displayLabel(field.name, field.typeNode)}色值`);

  const swatch = element('span', 'color-swatch');
  swatch.setAttribute('aria-hidden', 'true');
  pickerControl.append(picker, swatch);
  const updateSwatch = (color: string): void => {
    swatch.style.backgroundColor = /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(color)
      ? color
      : 'transparent';
  };
  updateSwatch(currentValue);
  text.addEventListener('input', () => {
    updateSwatch(text.value);
    const pickerColor = toPickerColor(text.value);
    if (pickerColor) picker.value = pickerColor;
  });
  picker.addEventListener('input', () => {
    text.value = picker.value;
    updateSwatch(picker.value);
  });
  control.append(text, pickerControl);
  return control;
}

function renderLengthControl(
  field: PropertyField,
  value: unknown,
  hints: Record<string, unknown>,
): HTMLElement {
  const currentValue = typeof value === 'string' ? value : '';
  const parsedValue = /^(-?\d+(?:\.\d+)?)(px|em|rem|%)$/.exec(currentValue);
  if (currentValue !== '' && !parsedValue) {
    const invalidControl = element('input', 'property-control');
    invalidControl.type = 'text';
    invalidControl.value = currentValue;
    invalidControl.dataset.editPath = pathKey(field.path);
    invalidControl.dataset.valueType = 'string';
    invalidControl.title = '当前值不符合长度格式，请输入数字和单位';
    return invalidControl;
  }

  const units = Array.isArray(hints.units)
    ? hints.units.filter(
        (unit): unit is string =>
          typeof unit === 'string' && ['px', 'em', 'rem', '%'].includes(unit),
      )
    : ['px', 'em', 'rem', '%'];
  const availableUnits = units.length > 0 ? units : ['px'];
  const defaultUnit =
    typeof hints.defaultUnit === 'string' && availableUnits.includes(hints.defaultUnit)
      ? hints.defaultUnit
      : availableUnits[0];
  const control = element('div', 'length-control');
  const number = element('input', 'property-control length-value');
  number.type = 'number';
  number.step = 'any';
  number.value = parsedValue?.[1] ?? '';
  number.dataset.lengthPath = pathKey(field.path);
  number.dataset.lengthPart = 'value';
  number.setAttribute('aria-label', `${displayLabel(field.name, field.typeNode)}长度`);

  const unit = element('select', 'property-control length-unit');
  unit.dataset.lengthPath = pathKey(field.path);
  unit.dataset.lengthPart = 'unit';
  unit.setAttribute('aria-label', `${displayLabel(field.name, field.typeNode)}单位`);
  for (const optionValue of availableUnits) {
    const option = element('option', '', optionValue);
    option.value = optionValue;
    unit.append(option);
  }
  unit.value = parsedValue?.[2] ?? defaultUnit;
  control.append(number, unit);
  return control;
}

function fieldControl(field: PropertyField, value: unknown): HTMLElement {
  const resolved = resolveTypeNode(field.typeNode);
  const hints = getUiHints(field.typeNode);
  const widget = typeof hints.widget === 'string' ? hints.widget : '';
  const isComplexWidget = widget === 'table' || widget === 'tags';
  const label = element(
    isComplexWidget ? 'div' : 'label',
    `property-field${isComplexWidget ? ' complex-property-field' : ''}`,
  );
  label.append(element('span', 'property-label', displayLabel(field.name, field.typeNode)));

  if (widget === 'table') {
    const itemSchema = arrayItemSchema(field.typeNode);
    const columns = tableColumnNames(field, itemSchema);
    if (columns.length > 0) {
      label.append(renderTableWidget(field, value, itemSchema, columns));
      return label;
    }
  }

  if (widget === 'tags' && Array.isArray(hints.options)) {
    label.append(renderTagsWidget(field, value, hints.options));
    return label;
  }

  if (resolved.type === 'boolean' || widget === 'switch') {
    const control = element('input', 'switch-input');
    control.type = 'checkbox';
    control.checked = typeof value === 'boolean' ? value : Boolean(field.typeNode.default);
    control.dataset.editPath = pathKey(field.path);
    control.dataset.valueType = 'boolean';
    label.append(control);
    return label;
  }

  if (resolved.type === 'enum' && Array.isArray(resolved.enum)) {
    const control = element('select', 'property-control');
    control.dataset.editPath = pathKey(field.path);
    control.dataset.valueType = 'string';
    const placeholder = element('option', '', '选择…');
    placeholder.value = '';
    control.append(placeholder);
    for (const option of resolved.enum) {
      const choice = element('option', '', String(option));
      choice.value = String(option);
      control.append(choice);
    }
    control.value = value === undefined ? '' : String(value);
    label.append(control);
    return label;
  }

  if (widget === 'color') {
    label.append(renderColorControl(field, value));
    return label;
  }

  if (widget === 'length') {
    label.append(renderLengthControl(field, value, hints));
    return label;
  }

  if (
    resolved.type === 'array' ||
    resolved.type === 'object' ||
    widget === 'table' ||
    widget === 'tags'
  ) {
    const control = element('textarea', 'property-control code-control');
    control.rows = 3;
    control.dataset.editPath = pathKey(field.path);
    control.dataset.valueType = 'json';
    control.value = value === undefined ? '' : JSON.stringify(value, null, 2);
    control.placeholder = '以 JSON 编辑复杂属性';
    label.append(control);
    return label;
  }

  const control = element('input', 'property-control');
  control.dataset.editPath = pathKey(field.path);
  if (resolved.type === 'integer' || resolved.type === 'number' || widget === 'number') {
    control.type = 'number';
    control.dataset.valueType = resolved.type === 'integer' ? 'integer' : 'number';
    if (typeof resolved.minimum === 'number') control.min = String(resolved.minimum);
    if (typeof resolved.maximum === 'number') control.max = String(resolved.maximum);
    control.value = value === undefined ? '' : String(value);
  } else {
    control.type = 'text';
    control.dataset.valueType = 'string';
    control.value = value === undefined ? '' : String(value);
    if (typeof hints.placeholder === 'string') control.placeholder = hints.placeholder;
  }
  label.append(control);
  return label;
}

function renderPackageField(componentType: string): HTMLElement | undefined {
  const available = [...renderPackages.entries()].filter(
    ([, manifest]) => manifest.component.type === componentType,
  );
  if (available.length === 0) return undefined;

  const project = readProject(projectDocument);
  const selectionMap = isRecord(project.renderers) ? project.renderers : {};
  const currentValue = selectionMap[componentType];
  const current: Record<string, unknown> = isRecord(currentValue) ? currentValue : {};
  const selectedKey =
    typeof current.package === 'string' &&
    typeof current.version === 'string' &&
    typeof current.variant === 'string'
      ? JSON.stringify([current.package, current.version, current.variant])
      : '';

  const group = element('details', 'property-group');
  group.open = true;
  group.append(element('summary', 'group-label', '渲染样式'));
  const field = element('label', 'property-field');
  field.append(element('span', 'property-label', '组件样式'));
  const select = element('select', 'property-control');
  select.dataset.rendererComponent = componentType;
  const defaultOption = element('option', '', '默认线框');
  defaultOption.value = '';
  select.append(defaultOption);

  for (const [, manifest] of available) {
    for (const [variantName, variant] of Object.entries(manifest.variants)) {
      const option = element('option', '', `${manifest.id} · ${variant.label}`);
      option.value = JSON.stringify([manifest.id, manifest.version, variantName]);
      select.append(option);
    }
  }
  select.value = selectedKey;
  field.append(select);
  group.append(field);
  return group;
}

function renderInspector(): void {
  inspectorElement.replaceChildren();
  const node = getCurrentNode();
  if (!node) {
    inspectorElement.append(element('p', 'empty-state', '选择一个组件查看和编辑属性'));
    return;
  }
  const definition = definitionsByType.get(node.type);
  const title = element('div', 'selected-component');
  title.append(
    element('span', 'component-symbol large', node.type.slice(0, 1)),
    element('div', '', definition?.label ?? node.type),
  );
  inspectorElement.append(title);

  const idField = element('label', 'property-field');
  idField.append(element('span', 'property-label', '节点 ID'));
  const idInput = element('input', 'property-control');
  idInput.type = 'text';
  idInput.value = node.id;
  idInput.dataset.editPath = pathKey([...selectedPath, 'id']);
  idInput.dataset.valueType = 'string';
  idField.append(idInput);
  inspectorElement.append(idField);

  const rendererField = renderPackageField(node.type);
  if (rendererField) inspectorElement.append(rendererField);

  if (!definition) {
    inspectorElement.append(element('p', 'empty-state', '此组件没有可用的内置属性定义。'));
    return;
  }

  const project = readProject(projectDocument);
  const groups = new Map<string, PropertyField[]>();
  for (const field of componentPropertyFields(definition, selectedPath)) {
    const fields = groups.get(field.group) ?? [];
    fields.push(field);
    groups.set(field.group, fields);
  }
  for (const [groupName, fields] of groups) {
    const group = element('details', 'property-group');
    group.open = true;
    group.append(element('summary', 'group-label', groupName));
    for (const field of fields) {
      group.append(fieldControl(field, valueAtPath(project, field.path)));
    }
    inspectorElement.append(group);
  }
}

function renderIssues(): void {
  issuesElement.replaceChildren();
  const errors = currentIssues.filter((issue) => issue.severity === 'error');
  issueCountElement.textContent = errors.length === 0 ? '无错误' : `${errors.length} 个错误`;
  issueCountElement.classList.toggle('has-errors', errors.length > 0);
  if (currentIssues.length === 0) {
    issuesElement.append(element('p', 'empty-state success-text', '项目校验通过'));
    return;
  }
  for (const issue of currentIssues) {
    const row = element(
      'div',
      `issue-row ${issue.severity === 'error' ? 'issue-error' : 'issue-warning'}`,
    );
    const details = element('div', 'issue-details');
    const message = typeof issue.message === 'string' ? issue.message : '未知校验问题';
    const pointer = typeof issue.pointer === 'string' ? issue.pointer : '';
    const file = issue.source?.file ?? fileName;
    const line = typeof issue.source?.line === 'number' ? issue.source.line : undefined;
    const column = typeof issue.source?.column === 'number' ? issue.source.column : undefined;
    const location = `${file}${line === undefined ? '' : `:${line}`}${
      column === undefined ? '' : `:${column}`
    }`;
    details.append(element('strong', 'issue-message', message));
    details.append(
      element('span', 'issue-location', pointer ? `${location} ${pointer}` : location),
    );
    row.append(element('span', 'issue-icon', issue.severity === 'error' ? '!' : 'i'), details);
    if (line !== undefined) {
      row.classList.add('issue-locatable');
      row.dataset.sourceLine = String(line);
      row.dataset.sourceColumn = String(column ?? 1);
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.title = '点击跳转到源码位置';
    }
    issuesElement.append(row);
  }
}

function validateProject(): void {
  try {
    const result = validateLdcProjectSource({
      project: { fileName, source: sourceText },
      specs: bundledSpecs,
      componentCatalogs: bundledComponentCatalogs,
      renderPackages: renderPackageSources,
    });
    currentIssues = result.issues;
    status(
      currentIssues.length === 0
        ? `${result.componentCount} 个组件定义已加载，项目有效`
        : `发现 ${currentIssues.filter((issue) => issue.severity === 'error').length} 个问题`,
      currentIssues.some((issue) => issue.severity === 'error'),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    currentIssues = [{ severity: 'error', code: 'editor-error', message, pointer: '/' }];
    status(message, true);
  }
  renderIssues();
}

function render(): void {
  renderPalette();
  renderTree();
  renderCanvas();
  updateCanvasModeButtons();
  renderInspector();
  if (!sourceDirty) {
    sourceEditor.value = sourceText;
    updateSourceLineNumbers();
    syncSourceScroll();
  }
  renderIssues();
  updateDirtyIndicators();
}

function selectPath(path: PathSegment[]): void {
  if (!allowVisualEdit()) return;
  selectedPath = path;
  if (path[0] === 'layout') activeSection = 'layout';
  if (path[0] === 'overlays') activeSection = 'overlays';
  render();
}

function addChild(type: string): void {
  if (!allowVisualEdit()) return;
  const definition = definitionsByType.get(type);
  if (!definition) return;
  if (definition.overlay) {
    addOverlayOfType(type);
    return;
  }
  const project = readProject(projectDocument);
  const parent = getCurrentNode();
  if (!parent) return;
  const parentDefinition = definitionsByType.get(parent.type);
  if (!parentDefinition?.capabilities?.container) {
    status('所选组件不支持子节点', true);
    return;
  }
  const childPath = [...selectedPath, 'children'];
  const previous = valueAtPath(project, childPath);
  const index = Array.isArray(previous) ? previous.length : 0;
  addSequenceItem(projectDocument, childPath, createComponentNode(definition, project));
  selectedPath = [...childPath, index];
  setSourceFromDocument();
  validateProject();
  render();
}

function addOverlayOfType(type: string): void {
  if (!allowVisualEdit()) return;
  const definition = definitionsByType.get(type);
  if (!definition?.overlay) {
    status(`组件 ${type} 不是浮层组件`, true);
    return;
  }
  const project = readProject(projectDocument);
  const overlays = Array.isArray(project.overlays) ? project.overlays : [];
  addSequenceItem(projectDocument, ['overlays'], createComponentNode(definition, project));
  activeSection = 'overlays';
  selectedPath = ['overlays', overlays.length];
  setSourceFromDocument();
  validateProject();
  render();
}

function addOverlay(): void {
  const definition = componentDefinitions.find((item) => item.overlay);
  if (!definition) {
    status('没有可用的浮层组件定义', true);
    return;
  }
  addOverlayOfType(definition.type);
}

function applyLengthEdit(path: PathSegment[], control: HTMLElement): void {
  if (!allowVisualEdit()) return;
  const container = control.closest<HTMLElement>('.length-control');
  const number = container?.querySelector<HTMLInputElement>('.length-value');
  const unit = container?.querySelector<HTMLSelectElement>('.length-unit');
  if (!number || !unit) return;
  if (number.validity.badInput) {
    number.setCustomValidity('请输入有效数字');
    number.reportValidity();
    return;
  }

  number.setCustomValidity('');
  if (number.value === '') removeValue(projectDocument, path);
  else updateValue(projectDocument, path, `${number.value}${unit.value}`);
  setSourceFromDocument();
  validateProject();
  render();
}

function applyEdit(
  path: PathSegment[],
  control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
): void {
  if (!allowVisualEdit()) return;
  let value: unknown;
  switch (control.dataset.valueType) {
    case 'boolean':
      value = (control as HTMLInputElement).checked;
      break;
    case 'integer':
    case 'number':
      if (control.validity.badInput) {
        control.setCustomValidity('请输入有效数字');
        control.reportValidity();
        return;
      }
      if (control.value === '') {
        value = undefined;
      } else {
        const parsed = Number(control.value);
        if (
          !Number.isFinite(parsed) ||
          (control.dataset.valueType === 'integer' && !Number.isInteger(parsed))
        ) {
          control.setCustomValidity(
            control.dataset.valueType === 'integer' ? '请输入有效整数' : '请输入有效数字',
          );
          control.reportValidity();
          return;
        }
        value = parsed;
      }
      break;
    case 'json':
      if (control.value.trim() === '') {
        value = undefined;
        break;
      }
      try {
        value = JSON.parse(control.value) as unknown;
      } catch {
        control.setCustomValidity('请输入有效 JSON');
        control.reportValidity();
        return;
      }
      break;
    default:
      value = control.value;
  }
  control.setCustomValidity('');
  if (value === undefined) removeValue(projectDocument, path);
  else updateValue(projectDocument, path, value);
  setSourceFromDocument();
  validateProject();
  render();
}

function applyRendererSelection(componentType: string, control: HTMLSelectElement): void {
  if (!allowVisualEdit()) return;
  if (!control.value) {
    removeValue(projectDocument, ['renderers', componentType]);
  } else {
    let selection: unknown;
    try {
      selection = JSON.parse(control.value) as unknown;
    } catch {
      status('无效的渲染样式选择', true);
      return;
    }
    if (
      !Array.isArray(selection) ||
      selection.length !== 3 ||
      !selection.every((part) => typeof part === 'string')
    ) {
      status('无效的渲染样式选择', true);
      return;
    }
    updateValue(projectDocument, ['renderers', componentType], {
      package: selection[0],
      version: selection[1],
      variant: selection[2],
    });
  }
  setSourceFromDocument();
  validateProject();
  render();
}

function removeSelected(): void {
  if (!allowVisualEdit()) return;
  if (selectedPath.length === 1 && selectedPath[0] === 'layout') {
    status('布局根节点不能删除', true);
    return;
  }
  const removed = removeSequenceItem(projectDocument, selectedPath);
  if (!removed) return;
  const project = readProject(projectDocument);
  selectedPath =
    selectedPath[0] === 'overlays' && Array.isArray(project.overlays) && project.overlays.length > 0
      ? ['overlays', 0]
      : ['layout'];
  activeSection = selectedPath[0] === 'overlays' ? 'overlays' : 'layout';
  setSourceFromDocument();
  validateProject();
  render();
}

function reorderSelected(offset: -1 | 1): void {
  if (!allowVisualEdit()) return;
  if (!moveSequenceItem(projectDocument, selectedPath, offset)) return;
  const last = selectedPath[selectedPath.length - 1];
  if (typeof last === 'number') selectedPath[selectedPath.length - 1] = last + offset;
  setSourceFromDocument();
  validateProject();
  render();
}

function replaceProject(source: string, nextFileName: string): void {
  sourceText = source;
  projectDocument = parseProject(source);
  sourceDirty = false;
  documentDirty = false;
  stateVersion += 1;
  fileName = nextFileName;
  sourceEditor.value = sourceText;
  selectedPath = ['layout'];
  activeSection = 'layout';
  validateProject();
  render();
}

async function importRenderPackage(files: FileList | null): Promise<void> {
  if (!files || files.length === 0) return;
  if (sourceDirty) {
    status('请先应用 YAML 修改，再导入渲染包', true);
    renderPackageInput.value = '';
    return;
  }
  const startedAtVersion = stateVersion;
  renderPackageInput.disabled = true;

  try {
    const selectedFiles = [...files];
    const manifestFiles = selectedFiles.filter(
      (file) =>
        (file.webkitRelativePath || file.name).endsWith('/package.crp.yaml') ||
        file.name === 'package.crp.yaml',
    );
    if (manifestFiles.length !== 1) {
      throw new Error('请选择只包含一个 package.crp.yaml 的渲染包目录');
    }
    const manifestFile = manifestFiles[0];
    const manifestPath = manifestFile.webkitRelativePath || manifestFile.name;
    const rootPrefix = manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1);
    const source: RenderPackageSource = {
      fileName: manifestPath,
      source: await manifestFile.text(),
      files: await Promise.all(
        selectedFiles
          .filter((file) => file !== manifestFile)
          .map(async (file) => {
            const relativePath = file.webkitRelativePath || file.name;
            if (!relativePath.startsWith(rootPrefix)) {
              throw new Error(`渲染包文件位于包目录之外: ${relativePath}`);
            }
            return {
              path: relativePath.slice(rootPrefix.length),
              content: new Uint8Array(await file.arrayBuffer()),
            };
          }),
      ),
    };
    const bundle = parseYamlSource(source.source);
    if (bundle.doc.errors.length > 0 || !isRenderPackageManifest(bundle.value)) {
      throw new Error(`无效的 package.crp.yaml: ${manifestPath}`);
    }
    const key = renderPackageKey(bundle.value.id, bundle.value.version);
    if (renderPackages.has(key)) {
      throw new Error(`渲染包已加载: ${key}`);
    }
    const validation = validateLdcProjectSource({
      project: { fileName, source: sourceText },
      specs: bundledSpecs,
      componentCatalogs: bundledComponentCatalogs,
      renderPackages: [...renderPackageSources, source],
    });
    const packageErrors = validation.issues.filter(
      (issue) => issue.severity === 'error' && issue.source?.file === source.fileName,
    );
    if (packageErrors.length > 0) {
      throw new Error(packageErrors.map((issue) => issue.message).join('\n'));
    }
    if (stateVersion !== startedAtVersion || sourceDirty) {
      status('导入渲染包期间项目已发生变化，已取消导入', true);
      return;
    }
    renderPackageSources.push(source);
    renderPackages.set(key, bundle.value);
    renderPackageFiles.set(key, source);
    validateProject();
    render();
    status(`已导入渲染包 ${key}`);
  } catch (error) {
    status(error instanceof Error ? error.message : String(error), true);
  } finally {
    renderPackageInput.disabled = false;
    renderPackageInput.value = '';
  }
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  if (hasUnsavedChanges() && !window.confirm('导入新文件会丢弃未保存的修改，继续吗？')) {
    fileInput.value = '';
    return;
  }
  const startedAtVersion = stateVersion;
  fileInput.disabled = true;
  try {
    const text = await file.text();
    if (stateVersion !== startedAtVersion) {
      status('载入文件期间项目已发生变化，已取消载入', true);
      return;
    }
    replaceProject(text, file.name);
    status(`已载入 ${file.name}`);
  } catch (error) {
    status(error instanceof Error ? error.message : String(error), true);
  } finally {
    fileInput.disabled = false;
    fileInput.value = '';
  }
});

renderPackageInput.addEventListener('change', () => {
  void importRenderPackage(renderPackageInput.files);
});

sourceEditor.addEventListener('input', () => {
  sourceText = sourceEditor.value;
  sourceDirty = true;
  stateVersion += 1;
  updateSourceLineNumbers();
  status('YAML 有未应用的修改');
  updateDirtyIndicators();
});
sourceEditor.addEventListener('scroll', syncSourceScroll);
sourceEditor.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  event.preventDefault();
  const start = sourceEditor.selectionStart;
  const end = sourceEditor.selectionEnd;
  sourceEditor.setRangeText('  ', start, end, 'end');
  sourceEditor.dispatchEvent(new Event('input', { bubbles: true }));
});

function saveProject(): void {
  const blob = new Blob([sourceText], { type: 'application/yaml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download =
    fileName.endsWith('.yaml') || fileName.endsWith('.yml') ? fileName : `${fileName}.ldc.yaml`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  if (!sourceDirty) documentDirty = false;
  updateDirtyIndicators();
  status(
    sourceDirty ? `已保存 ${link.download}（YAML 尚未应用到画布）` : `已保存 ${link.download}`,
  );
}

root.querySelector('#export-button')?.addEventListener('click', saveProject);
window.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  saveProject();
});

rightTabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setRightTab(button.dataset.rightTab === 'source' ? 'source' : 'inspector');
  });
});

modeEditButton.addEventListener('click', () => setCanvasMode('edit'));
modePreviewButton.addEventListener('click', () => setCanvasMode('preview'));

rightResizer.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  event.preventDefault();
  const startX = event.clientX;
  const startWidth = rightPanelWidth;
  rightResizer.setPointerCapture(event.pointerId);
  rightResizer.classList.add('dragging');
  document.body.classList.add('resizing-right-panel');
  const onMove = (moveEvent: PointerEvent) => {
    applyRightPanelWidth(startWidth + startX - moveEvent.clientX);
  };
  const stop = () => {
    rightResizer.classList.remove('dragging');
    document.body.classList.remove('resizing-right-panel');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
});
rightResizer.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    applyRightPanelWidth(rightPanelWidth + 16);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    applyRightPanelWidth(rightPanelWidth - 16);
  }
});
rightResizer.addEventListener('dblclick', () => applyRightPanelWidth(DEFAULT_RIGHT_PANEL_WIDTH));
window.addEventListener('resize', () => applyRightPanelWidth(rightPanelWidth));

root.querySelector('#validate-button')?.addEventListener('click', validateProject);

issuesElement.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const row = target.closest<HTMLElement>('[data-source-line]');
  if (!row?.dataset.sourceLine) return;
  revealSourcePosition(Number(row.dataset.sourceLine), Number(row.dataset.sourceColumn ?? '1'));
});

issuesElement.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (!(event.target instanceof HTMLElement)) return;
  const row = event.target.closest<HTMLElement>('[data-source-line]');
  if (!row) return;
  event.preventDefault();
  row.click();
});

paletteElement.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLButtonElement>('[data-component-type]');
  if (button?.dataset.componentType) addChild(button.dataset.componentType);
});

treeElement.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const path = parsePath(target.closest<HTMLElement>('[data-node-path]')?.dataset.nodePath);
  if (path) selectPath(path);
});

canvasElement.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const path = parsePath(target.closest<HTMLElement>('[data-node-path]')?.dataset.nodePath);
  if (path) selectPath(path);
});
canvasElement.addEventListener('dragover', handleCanvasDragOver);
canvasElement.addEventListener('dragleave', (event) => {
  if (!(event.relatedTarget instanceof Node) || !canvasElement.contains(event.relatedTarget)) {
    clearDropTarget();
  }
});
canvasElement.addEventListener('drop', handleCanvasDrop);
window.addEventListener('dragend', () => {
  draggedComponentType = undefined;
  paletteElement.querySelectorAll<HTMLElement>('.palette-item.dragging').forEach((item) => {
    item.classList.remove('dragging');
  });
  clearDropTarget();
});

inspectorElement.addEventListener('change', (event) => {
  const target = event.target;
  if (
    !(
      target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
    )
  ) {
    return;
  }
  if (target instanceof HTMLSelectElement && target.dataset.rendererComponent) {
    applyRendererSelection(target.dataset.rendererComponent, target);
    return;
  }
  const lengthPath = parsePath(target.dataset.lengthPath);
  if (lengthPath) {
    applyLengthEdit(lengthPath, target);
    return;
  }
  const path = parsePath(target.dataset.editPath);
  if (path) applyEdit(path, target);
});

root.querySelector('#delete-node')?.addEventListener('click', removeSelected);
root.querySelector('#move-up')?.addEventListener('click', () => reorderSelected(-1));
root.querySelector('#move-down')?.addEventListener('click', () => reorderSelected(1));
root.querySelector('#add-overlay')?.addEventListener('click', addOverlay);

projectTabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (!allowVisualEdit()) return;
    activeSection = button.dataset.section === 'overlays' ? 'overlays' : 'layout';
    selectedPath = activeSection === 'layout' ? ['layout'] : ['overlays', 0];
    render();
  });
});

root.querySelector('#apply-source')?.addEventListener('click', () => {
  const candidate = sourceEditor.value;
  const hadPendingSourceEdit = sourceDirty;
  const parsed = parseProject(candidate);
  if (parsed.errors.length > 0) {
    currentIssues = parsed.errors.map((error) => {
      const position = error.linePos?.[0];
      return {
        severity: 'error' as const,
        code: 'yaml-parse',
        message: error.message,
        pointer: '/',
        source: {
          file: fileName,
          line: position?.line,
          column: position?.col,
        },
      };
    });
    renderIssues();
    status('YAML 语法错误，未应用修改，请查看校验结果', true);
    return;
  }
  const changed = hadPendingSourceEdit || candidate !== sourceText;
  sourceText = candidate;
  projectDocument = parsed;
  sourceDirty = false;
  if (changed) {
    documentDirty = true;
    stateVersion += 1;
  }
  selectedPath = ['layout'];
  activeSection = 'layout';
  validateProject();
  render();
  status('YAML 已应用');
});

applyRightPanelWidth(DEFAULT_RIGHT_PANEL_WIDTH);
render();
validateProject();
window.addEventListener('beforeunload', (event) => {
  if (!hasUnsavedChanges()) return;
  event.preventDefault();
  event.returnValue = '';
});
