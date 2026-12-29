import { parseYamlSource } from 'any-dsl-core/browser';
import type {
  RenderPackageManifest,
  RenderPackageSource,
} from 'layout-dsl-core/render-package/browser';
import { bundledComponentCatalogs, bundledRenderPackages, bundledSpecs } from './assets.js';
import type { ComponentDefinition } from './project-model.js';
import { isRecord } from './project-model.js';

interface TypeNode extends Record<string, unknown> {
  type?: string;
  fields?: Record<string, TypeNode>;
  extensions?: Record<string, unknown>;
}

const specTypes = new Map<string, TypeNode>();
for (const sourceFile of bundledSpecs) {
  const bundle = parseYamlSource(sourceFile.source);
  if (bundle.doc.errors.length > 0 || !isRecord(bundle.value)) {
    throw new Error(`Invalid bundled spec: ${sourceFile.fileName}`);
  }
  if (typeof bundle.value.id !== 'string' || !isRecord(bundle.value.types)) continue;
  for (const [name, typeNode] of Object.entries(bundle.value.types)) {
    if (isRecord(typeNode)) specTypes.set(`${bundle.value.id}#${name}`, typeNode as TypeNode);
  }
}

const componentDefinitions = bundledComponentCatalogs.flatMap((sourceFile) => {
  const bundle = parseYamlSource(sourceFile.source);
  if (bundle.doc.errors.length > 0 || !isRecord(bundle.value)) {
    throw new Error(`Invalid bundled component catalog: ${sourceFile.fileName}`);
  }
  if (!Array.isArray(bundle.value.componentDefs)) return [];
  return bundle.value.componentDefs.filter(
    (definition): definition is ComponentDefinition =>
      isRecord(definition) &&
      typeof definition.type === 'string' &&
      typeof definition.label === 'string' &&
      typeof definition.category === 'string' &&
      isRecord(definition.propsType),
  );
});
const definitionsByType = new Map(
  componentDefinitions.map((definition) => [definition.type, definition]),
);

function isRenderPackageManifest(value: unknown): value is RenderPackageManifest {
  if (!isRecord(value) || !isRecord(value.component) || !isRecord(value.bindings)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.version === 'string' &&
    typeof value.defaultVariant === 'string' &&
    typeof value.component.type === 'string' &&
    typeof value.component.version === 'number' &&
    Array.isArray(value.bindings.props) &&
    Array.isArray(value.bindings.slots) &&
    isRecord(value.variants)
  );
}

function renderPackageKey(id: string, version: string): string {
  return `${id}@${version}`;
}

const renderPackageSources: RenderPackageSource[] = [...bundledRenderPackages];
const renderPackages = new Map<string, RenderPackageManifest>();
const renderPackageFiles = new Map<string, RenderPackageSource>();
for (const source of renderPackageSources) {
  const bundle = parseYamlSource(source.source);
  if (bundle.doc.errors.length > 0 || !isRenderPackageManifest(bundle.value)) {
    throw new Error(`Invalid bundled render package: ${source.fileName}`);
  }
  const key = renderPackageKey(bundle.value.id, bundle.value.version);
  renderPackages.set(key, bundle.value);
  renderPackageFiles.set(key, source);
}

export type { TypeNode };
export {
  componentDefinitions,
  definitionsByType,
  isRenderPackageManifest,
  renderPackageFiles,
  renderPackageKey,
  renderPackageSources,
  renderPackages,
  specTypes,
};
