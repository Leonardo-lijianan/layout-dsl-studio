# Layout DSL Studio

The npm package and folder are `layout-dsl-studio`.
It is a Vite application for visually editing `layout-dsl-core` project files. It uses plain
TypeScript, HTML, and CSS and is an independent npm package; the two core packages are consumed
through their package entry points.

## Run

```sh
npm install
npm run dev
```

Until `any-dsl-core` and `layout-dsl-core` are published, install them from the sibling folders
instead (build both first; see the repository README):

```sh
npm install --no-save ../any-dsl-core ../layout-dsl-core
```

The editor opens the bundled example project by default. Its editor-owned copy lives in
`projects/example.ldc.yaml`; the test fixture under `layout-dsl-core/test/projects` is not imported.
Use **打开 YAML** to import a project and
**导出 YAML** to download edits. Files stay in the browser; there is no server-side persistence.

The built-in examples include Card (default/outlined), Button (default/primary/danger), Alert
(info/success/warning/error), and Tag (neutral/blue/green). The canvas uses the selected package
variant and falls back to a structural preview for components without a selected renderer. Renderer
HTML is sanitized, package CSS runs inside a shadow root, and declared props, children, and slots
are bound from the LDC component. Row, Grid, Space, and Col also receive basic layout previews.

Use **导入渲染包** to select a package folder containing `package.crp.yaml`, templates, styles, and
assets. Imported packages are validated in the browser and remain local to the current editor
session. Select a renderer variant in the component inspector; the package/version/variant choice
is saved in the project's `renderers` map. Component properties are generated from the catalog's
`propsType` and `x-ui` metadata. Project-level state, actions, dictionaries, permissions, and
arbitrary metadata remain editable through the YAML source panel.

The supported `extensions.x-ui.widget` controls include `table` and `tags`: `table` renders array
items as editable rows using the declared `columns` and item schema, with add/remove actions;
`tags` renders the declared `options` as toggles and shows the currently selected values. Values
keep their original YAML shapes, including object entries in mixed string/object arrays.
The shared `ldc:common#Color` and `ldc:common#Length` types provide color-swatch/hex and
number/unit controls. The swatch opens the native color picker. Put reusable widget defaults such
as allowed length units and the default unit on the shared ADC type; use a component prop field's
`extensions.x-ui` in a CDS catalog to override or add component-specific labels, grouping, and
widget hints. Shared style fields also use `x-ui.group` to split the inspector into collapsible
sections such as background, typography, spacing, and layout.

On desktop, the editor fills the viewport and panels scroll internally. At narrower widths, the
document returns to normal page scrolling. Use the top-bar toggles to show or hide the project
structure, YAML source, and validation results panels; these panels are hidden by default.
