import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addSequenceItem,
  parseProject,
  readProject,
  removeSequenceItem,
  removeValue,
  updateValue,
} from '../src/project-model.ts';

const projectSource = `
layout:
  id: page
  type: Row
  children:
    - id: filter
      type: FilterBar
      props:
        fields:
          - { name: kw, label: Keyword, widget: Input }
        actions:
          - { label: Create, action: create }
`;

test('editing cells after adding a table row preserves YAML sequences', () => {
  const document = parseProject(projectSource);
  const fieldsPath = ['layout', 'children', 0, 'props', 'fields'];

  addSequenceItem(document, fieldsPath, { name: '', label: '', widget: 'Input' });
  updateValue(document, [...fieldsPath, 1, 'name'], 'email');
  updateValue(document, [...fieldsPath, 1, 'label'], 'Email');

  const fields = readProject(document).layout.children[0].props.fields;
  assert.deepEqual(fields[1], { name: 'email', label: 'Email', widget: 'Input' });
  assert.equal(document.errors.length, 0);
  assert.equal(removeSequenceItem(document, [...fieldsPath, 1]), true);
  assert.equal(readProject(document).layout.children[0].props.fields.length, 1);
});

test('adding a tag option to a missing sequence creates an editable YAML sequence', () => {
  const document = parseProject(projectSource);
  const actionsPath = ['layout', 'children', 0, 'props', 'actions'];

  removeValue(document, actionsPath);
  addSequenceItem(document, actionsPath, 'Query');
  updateValue(document, [...actionsPath, 0], 'Reset');

  assert.deepEqual(readProject(document).layout.children[0].props.actions, ['Reset']);
  assert.equal(document.errors.length, 0);
});
