import coreSpec from 'any-dsl-core/assets/schemas/core.adc.yaml?raw';
import compositeCatalog from 'layout-dsl-core/assets/components/builtin/composite.cds.yaml?raw';
import formCatalog from 'layout-dsl-core/assets/components/builtin/form.cds.yaml?raw';
import layoutCatalog from 'layout-dsl-core/assets/components/builtin/layout.cds.yaml?raw';
import alertPackage from 'layout-dsl-core/assets/render-packages/builtin/alert/package.crp.yaml?raw';
import alertBaseStyles from 'layout-dsl-core/assets/render-packages/builtin/alert/styles/base.css?raw';
import alertErrorStyles from 'layout-dsl-core/assets/render-packages/builtin/alert/styles/error.css?raw';
import alertInfoStyles from 'layout-dsl-core/assets/render-packages/builtin/alert/styles/info.css?raw';
import alertSuccessStyles from 'layout-dsl-core/assets/render-packages/builtin/alert/styles/success.css?raw';
import alertWarningStyles from 'layout-dsl-core/assets/render-packages/builtin/alert/styles/warning.css?raw';
import alertTemplate from 'layout-dsl-core/assets/render-packages/builtin/alert/templates/alert.html?raw';
import buttonPackage from 'layout-dsl-core/assets/render-packages/builtin/button/package.crp.yaml?raw';
import buttonBaseStyles from 'layout-dsl-core/assets/render-packages/builtin/button/styles/base.css?raw';
import buttonDangerStyles from 'layout-dsl-core/assets/render-packages/builtin/button/styles/danger.css?raw';
import buttonDefaultStyles from 'layout-dsl-core/assets/render-packages/builtin/button/styles/default.css?raw';
import buttonPrimaryStyles from 'layout-dsl-core/assets/render-packages/builtin/button/styles/primary.css?raw';
import buttonTemplate from 'layout-dsl-core/assets/render-packages/builtin/button/templates/button.html?raw';
import cardPackage from 'layout-dsl-core/assets/render-packages/builtin/card/package.crp.yaml?raw';
import cardDefaultStyles from 'layout-dsl-core/assets/render-packages/builtin/card/styles/default.css?raw';
import cardOutlinedStyles from 'layout-dsl-core/assets/render-packages/builtin/card/styles/outlined.css?raw';
import cardDefaultTemplate from 'layout-dsl-core/assets/render-packages/builtin/card/templates/default.html?raw';
import cardOutlinedTemplate from 'layout-dsl-core/assets/render-packages/builtin/card/templates/outlined.html?raw';
import tagPackage from 'layout-dsl-core/assets/render-packages/builtin/tag/package.crp.yaml?raw';
import tagBaseStyles from 'layout-dsl-core/assets/render-packages/builtin/tag/styles/base.css?raw';
import tagBlueStyles from 'layout-dsl-core/assets/render-packages/builtin/tag/styles/blue.css?raw';
import tagGreenStyles from 'layout-dsl-core/assets/render-packages/builtin/tag/styles/green.css?raw';
import tagNeutralStyles from 'layout-dsl-core/assets/render-packages/builtin/tag/styles/neutral.css?raw';
import tagTemplate from 'layout-dsl-core/assets/render-packages/builtin/tag/templates/tag.html?raw';
import cdsSpec from 'layout-dsl-core/assets/schemas/cds.adc.yaml?raw';
import commonSpec from 'layout-dsl-core/assets/schemas/common.adc.yaml?raw';
import crpSpec from 'layout-dsl-core/assets/schemas/crp.adc.yaml?raw';
import ldcSpec from 'layout-dsl-core/assets/schemas/ldc.adc.yaml?raw';
import exampleProject from '../projects/example.ldc.yaml?raw';

const bundledSpecs = [
  { fileName: 'core.adc.yaml', source: coreSpec },
  { fileName: 'common.adc.yaml', source: commonSpec },
  { fileName: 'cds.adc.yaml', source: cdsSpec },
  { fileName: 'crp.adc.yaml', source: crpSpec },
  { fileName: 'ldc.adc.yaml', source: ldcSpec },
];

const bundledComponentCatalogs = [
  { fileName: 'composite.cds.yaml', source: compositeCatalog },
  { fileName: 'form.cds.yaml', source: formCatalog },
  { fileName: 'layout.cds.yaml', source: layoutCatalog },
];

const bundledRenderPackages = [
  {
    fileName: 'builtin/card/package.crp.yaml',
    source: cardPackage,
    files: [
      { path: 'templates/default.html', content: cardDefaultTemplate },
      { path: 'templates/outlined.html', content: cardOutlinedTemplate },
      { path: 'styles/default.css', content: cardDefaultStyles },
      { path: 'styles/outlined.css', content: cardOutlinedStyles },
    ],
  },
  {
    fileName: 'builtin/button/package.crp.yaml',
    source: buttonPackage,
    files: [
      { path: 'templates/button.html', content: buttonTemplate },
      { path: 'styles/base.css', content: buttonBaseStyles },
      { path: 'styles/default.css', content: buttonDefaultStyles },
      { path: 'styles/primary.css', content: buttonPrimaryStyles },
      { path: 'styles/danger.css', content: buttonDangerStyles },
    ],
  },
  {
    fileName: 'builtin/alert/package.crp.yaml',
    source: alertPackage,
    files: [
      { path: 'templates/alert.html', content: alertTemplate },
      { path: 'styles/base.css', content: alertBaseStyles },
      { path: 'styles/info.css', content: alertInfoStyles },
      { path: 'styles/success.css', content: alertSuccessStyles },
      { path: 'styles/warning.css', content: alertWarningStyles },
      { path: 'styles/error.css', content: alertErrorStyles },
    ],
  },
  {
    fileName: 'builtin/tag/package.crp.yaml',
    source: tagPackage,
    files: [
      { path: 'templates/tag.html', content: tagTemplate },
      { path: 'styles/base.css', content: tagBaseStyles },
      { path: 'styles/neutral.css', content: tagNeutralStyles },
      { path: 'styles/blue.css', content: tagBlueStyles },
      { path: 'styles/green.css', content: tagGreenStyles },
    ],
  },
];

export { bundledComponentCatalogs, bundledRenderPackages, bundledSpecs, exampleProject };
