import type { TypeNode } from './editor-catalog.js';
import { specTypes } from './editor-catalog.js';
import type { ComponentDefinition, PathSegment } from './project-model.js';
import { isRecord } from './project-model.js';

function resolveTypeNode(typeNode: TypeNode): TypeNode {
  if (typeNode.type !== 'ref' || typeof typeNode.ref !== 'string') return typeNode;
  const direct = specTypes.get(typeNode.ref);
  if (direct) return direct;
  if (typeNode.ref.includes('#')) return typeNode;
  const localMatches = [...specTypes.entries()].filter(([name]) =>
    name.endsWith(`#${typeNode.ref}`),
  );
  return localMatches.length === 1 ? localMatches[0][1] : typeNode;
}

function getUiHints(typeNode: TypeNode): Record<string, unknown> {
  const extensions = isRecord(typeNode.extensions) ? typeNode.extensions : {};
  const ownHints = isRecord(extensions['x-ui']) ? extensions['x-ui'] : {};
  const resolved = resolveTypeNode(typeNode);
  if (resolved === typeNode) return ownHints;
  const resolvedExtensions = isRecord(resolved.extensions) ? resolved.extensions : {};
  const inheritedHints = isRecord(resolvedExtensions['x-ui']) ? resolvedExtensions['x-ui'] : {};
  return { ...inheritedHints, ...ownHints };
}

function displayLabel(fieldName: string, typeNode: TypeNode): string {
  const hints = getUiHints(typeNode);
  return typeof hints.label === 'string' ? hints.label : fieldName;
}

interface PropertyField {
  name: string;
  path: PathSegment[];
  typeNode: TypeNode;
  group: string;
  order: number;
}

function componentPropertyFields(
  definition: ComponentDefinition,
  nodePath: PathSegment[],
): PropertyField[] {
  const propsType = definition.propsType;
  if (!propsType || !isRecord(propsType.fields)) return [];
  const fields: PropertyField[] = [];
  for (const [name, untypedField] of Object.entries(propsType.fields)) {
    if (!isRecord(untypedField)) continue;
    const field = untypedField as TypeNode;
    if (isRecord(field.extensions) && field.extensions['x-derived'] === true) continue;
    const resolved = resolveTypeNode(field);
    if (name === 'style' && resolved.type === 'object' && isRecord(resolved.fields)) {
      for (const [styleName, styleField] of Object.entries(resolved.fields)) {
        if (!isRecord(styleField)) continue;
        const styleType = styleField as TypeNode;
        const hints = getUiHints(styleType);
        fields.push({
          name: styleName,
          path: [...nodePath, 'props', name, styleName],
          typeNode: styleType,
          group: typeof hints.group === 'string' ? hints.group : '样式',
          order: typeof hints.order === 'number' ? hints.order : 0,
        });
      }
      continue;
    }
    const hints = getUiHints(field);
    fields.push({
      name,
      path: [...nodePath, 'props', name],
      typeNode: field,
      group: typeof hints.group === 'string' ? hints.group : '属性',
      order: typeof hints.order === 'number' ? hints.order : 0,
    });
  }
  return fields.sort(
    (left, right) => left.group.localeCompare(right.group) || left.order - right.order,
  );
}

function arrayItemSchema(typeNode: TypeNode): TypeNode | undefined {
  if (!isRecord(typeNode.of)) return undefined;
  return resolveTypeNode(typeNode.of as TypeNode);
}

function objectSchemaFields(typeNode: TypeNode | undefined): Record<string, TypeNode> | undefined {
  if (typeNode?.type !== 'object' || !isRecord(typeNode.fields)) return undefined;
  return typeNode.fields as Record<string, TypeNode>;
}

function tableColumnNames(field: PropertyField, itemSchema: TypeNode | undefined): string[] {
  const hints = getUiHints(field.typeNode);
  if (Array.isArray(hints.columns)) {
    const columns = hints.columns.filter((column): column is string => typeof column === 'string');
    if (columns.length > 0) return columns;
  }
  return Object.keys(objectSchemaFields(itemSchema) ?? {});
}

function createTableRow(itemSchema: TypeNode | undefined): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const fields = objectSchemaFields(itemSchema);
  if (!fields) return row;
  for (const [name, schema] of Object.entries(fields)) {
    if (Object.hasOwn(schema, 'default')) {
      row[name] = schema.default;
      continue;
    }
    if (schema.required !== true) continue;
    const resolved = resolveTypeNode(schema);
    if (resolved.type === 'enum' && Array.isArray(resolved.enum)) {
      row[name] = resolved.enum[0] ?? '';
    } else if (resolved.type === 'boolean') {
      row[name] = false;
    } else if (resolved.type === 'integer' || resolved.type === 'number') {
      row[name] = typeof resolved.minimum === 'number' ? resolved.minimum : 0;
    } else {
      row[name] = '';
    }
  }
  return row;
}

function tagValueLabel(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (isRecord(value)) {
    const label = typeof value.label === 'string' ? value.label : '';
    const action = typeof value.action === 'string' ? value.action : '';
    if (label && action) return `${label} · ${action}`;
    if (label || action) return label || action;
  }
  return JSON.stringify(value) ?? String(value);
}

export type { PropertyField };
export {
  arrayItemSchema,
  componentPropertyFields,
  createTableRow,
  displayLabel,
  getUiHints,
  objectSchemaFields,
  resolveTypeNode,
  tableColumnNames,
  tagValueLabel,
};
