import { isSeq, parseDocument } from 'yaml';

type PathSegment = string | number;
type ProjectDocument = ReturnType<typeof parseDocument>;

interface LdcNode {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  children?: LdcNode[];
  slots?: Record<string, LdcNode[]>;
  [key: string]: unknown;
}

interface LdcProject {
  layout?: LdcNode;
  overlays?: LdcNode[];
  [key: string]: unknown;
}

interface ComponentDefinition {
  type: string;
  label: string;
  category: string;
  overlay?: boolean;
  defaults?: Record<string, unknown>;
  capabilities?: {
    container?: boolean;
    slots?: string[];
  };
  propsType?: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLdcNode(value: unknown): value is LdcNode {
  return isRecord(value) && typeof value.id === 'string' && typeof value.type === 'string';
}

function readProject(document: ProjectDocument): LdcProject {
  if (document.errors.length > 0) return {};
  const value: unknown = document.toJS();
  return isRecord(value) ? (value as LdcProject) : {};
}

function valueAtPath(value: unknown, path: readonly PathSegment[]): unknown {
  let current = value;
  for (const segment of path) {
    if (Array.isArray(current) && typeof segment === 'number') {
      current = current[segment];
    } else if (isRecord(current) && typeof segment === 'string') {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function collectNodeIds(project: LdcProject): Set<string> {
  const ids = new Set<string>();
  const visit = (node: unknown): void => {
    if (!isRecord(node)) return;
    if (typeof node.id === 'string') ids.add(node.id);
    if (Array.isArray(node.children)) node.children.forEach(visit);
    if (isRecord(node.slots)) {
      for (const slotNodes of Object.values(node.slots)) {
        if (Array.isArray(slotNodes)) slotNodes.forEach(visit);
      }
    }
  };
  visit(project.layout);
  if (Array.isArray(project.overlays)) project.overlays.forEach(visit);
  return ids;
}

function collectFieldDefaults(typeNode: unknown): Record<string, unknown> {
  if (!isRecord(typeNode) || typeNode.type !== 'object' || !isRecord(typeNode.fields)) return {};
  const defaults: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(typeNode.fields)) {
    if (isRecord(field) && Object.hasOwn(field, 'default')) {
      defaults[name] = field.default;
    }
  }
  return defaults;
}

function createComponentNode(definition: ComponentDefinition, project: LdcProject): LdcNode {
  const ids = collectNodeIds(project);
  const stem = `${definition.type.slice(0, 1).toLowerCase()}${definition.type.slice(1)}`;
  let suffix = 1;
  while (ids.has(`${stem}${suffix}`)) suffix += 1;

  const defaults = definition.defaults ?? {};
  const props = {
    ...(isRecord(defaults.props) ? defaults.props : {}),
    ...collectFieldDefaults(definition.propsType),
  };
  const node: LdcNode = {
    id: `${stem}${suffix}`,
    type: definition.type,
    props,
  };
  if (isRecord(defaults.slots))
    node.slots = structuredClone(defaults.slots) as Record<string, LdcNode[]>;
  return node;
}

function addSequenceItem(
  document: ProjectDocument,
  path: readonly PathSegment[],
  value: unknown,
): void {
  const sequence = document.getIn(path as (string | number)[], true);
  if (isSeq(sequence)) {
    sequence.add(document.createNode(value));
  } else {
    document.setIn(path as (string | number)[], document.createNode([value]));
  }
}

function insertSequenceItem(
  document: ProjectDocument,
  path: readonly PathSegment[],
  index: number,
  value: unknown,
): boolean {
  const sequence = document.getIn(path as (string | number)[], true);
  if (!isSeq(sequence) || !Number.isInteger(index) || index < 0 || index > sequence.items.length) {
    return false;
  }
  sequence.items.splice(index, 0, document.createNode(value));
  return true;
}

function removeSequenceItem(document: ProjectDocument, path: readonly PathSegment[]): boolean {
  const index = path[path.length - 1];
  const parentPath = path.slice(0, -1);
  const sequence = document.getIn(parentPath as (string | number)[], true);
  if (typeof index !== 'number' || !isSeq(sequence)) return false;
  sequence.delete(index);
  return true;
}

function moveSequenceItem(
  document: ProjectDocument,
  path: readonly PathSegment[],
  offset: -1 | 1,
): boolean {
  const index = path[path.length - 1];
  const parentPath = path.slice(0, -1);
  const sequence = document.getIn(parentPath as (string | number)[], true);
  if (typeof index !== 'number' || !isSeq(sequence)) return false;
  const destination = index + offset;
  if (destination < 0 || destination >= sequence.items.length) return false;
  const [item] = sequence.items.splice(index, 1);
  if (item === undefined) return false;
  sequence.items.splice(destination, 0, item);
  return true;
}

function updateValue(
  document: ProjectDocument,
  path: readonly PathSegment[],
  value: unknown,
): void {
  document.setIn(path as (string | number)[], value);
}

function removeValue(document: ProjectDocument, path: readonly PathSegment[]): void {
  document.deleteIn(path as (string | number)[]);
}

function serializeProject(document: ProjectDocument): string {
  return document.toString({ lineWidth: 100 });
}

function parseProject(source: string): ProjectDocument {
  return parseDocument(source);
}

export type { ComponentDefinition, LdcNode, LdcProject, PathSegment, ProjectDocument };
export {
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
};
