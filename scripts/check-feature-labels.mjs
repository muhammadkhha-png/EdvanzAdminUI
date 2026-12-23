// Compares src/app/shared/utils/api-feature-keys.ts with the API's C# source.
//
//   npm run check:labels                      (API checkout next to this one: ../EDvanzz)
//   npm run check:labels -- --api <folder>    (another API checkout)
//
// The other half is the TypeScript build: a key listed there without a label in feature-labels.ts or pi-format.ts
// does not compile. Together: a new API feature with no label is caught before anyone sees a raw key.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const flag = process.argv.indexOf('--api');
const api = flag > 0 ? resolve(process.argv[flag + 1] ?? '') : resolve(root, '../EDvanzz');
if (!existsSync(join(api, 'Edvanz.slnx'))) {
  console.error(`No API checkout at ${api}. Give its folder: npm run check:labels -- --api <folder>`);
  process.exit(2);
}

const source = readFileSync(join(root, 'src/app/shared/utils/api-feature-keys.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const listed = await import(`data:text/javascript,${encodeURIComponent(js)}`);

const read = (path) => (existsSync(join(api, path)) ? readFileSync(join(api, path), 'utf8') : null);
const camel = (s) => s[0].toLowerCase() + s.slice(1);
const all = (text, re) => [...text.matchAll(re)].map((m) => m[1]);
/** The names of one C# enum. */
const enumNames = (text, name) => {
  const body = new RegExp(`enum ${name}\\b[^{]*\\{([\\s\\S]*?)\\n\\}`).exec(text)?.[1];
  return body ? all(body, /^\s*([A-Z]\w*)\s*=/gm) : [];
};
/** The text from one marker to the next, so another table of the same file is not read. */
const between = (text, from, to) => {
  const start = text.indexOf(from);
  if (start < 0) return '';
  const end = text.indexOf(to, start);
  return text.slice(start, end < 0 ? undefined : end);
};

const ADVISOR = 'Edvanz.Domain/Enums/AdvisorFeature.cs';
const CATALOGUE = 'Edvanz.Application/Services/ProductInsights/ProductInsightsCatalogue.cs';
const TURN_ON = 'Edvanz.Application/Services/SettingsTurnOnService.cs';
const checks = [
  ['ADVISOR_FEATURE_KEYS', ADVISOR, (t) => enumNames(t, 'AdvisorFeature').map(camel)],
  ['ADVISOR_STATE_KEYS', ADVISOR, (t) => enumNames(t, 'AdvisorUseState').map(camel)],
  ['REPORT_TYPE_KEYS', ADVISOR, (t) => enumNames(t, 'AiIssueReportType').map(camel)],
  ['TURN_ON_SETTING_KEYS', ADVISOR, (t) => enumNames(t, 'TurnOnSetting').map(camel)],
  ['TURN_ON_REASON_KEYS', TURN_ON, (t) => [
    ...all(between(t, 'string? SkipReason(', 'async Task<Result'), /(?:\?|:|return)\s*"(\w+)"/g),
    ...all(between(t, 'string? why =', 'if (why is not null)'), /\?\s*"(\w+)"/g),
  ]],
  ['USAGE_FEATURE_KEYS', 'Edvanz.Domain/Constants/UsageFeatureCatalogue.cs', (t) => all(t, /new\(UsageFeature\.\w+,\s*"(\w+)"/g)],
  ['USAGE_MODULE_KEYS', 'Edvanz.Domain/Enums/UsageModules.cs', (t) => enumNames(t, 'UsageModules').filter((n) => n !== 'None')],
  ['ADOPTION_FEATURE_KEYS', CATALOGUE, (t) => all(between(t, 'IReadOnlyList<FeatureInfo> Features', '\n    };'), /new\("(\w+)"/g)],
  ['FUNNEL_KEYS', CATALOGUE, (t) => all(between(t, 'FunnelInfo> Funnels', '\n    };'), /\["(\w+)"\]/g)],
];

let problems = 0;
for (const [name, path, parse] of checks) {
  const text = read(path);
  const inApi = text === null ? [] : [...new Set(parse(text))];
  if (inApi.length === 0) {
    problems++;
    console.error(`✗ ${name}: nothing could be read from ${path}. This API checkout is older than the console, or the file moved (then fix this script).`);
    continue;
  }
  const missing = inApi.filter((k) => !listed[name].includes(k));
  const gone = listed[name].filter((k) => !inApi.includes(k));
  if (missing.length > 0) {
    problems++;
    console.error(`✗ ${name}: the API sends ${missing.join(', ')}. Add it to api-feature-keys.ts, then give it a label.`);
  } else {
    console.log(`✓ ${name}: ${inApi.length} keys`);
  }
  // Not a failure: an older API checkout does not know the newest keys, and a label too many harms nobody.
  if (gone.length > 0) console.log(`  (not in this API checkout: ${gone.join(', ')})`);
}
if (problems > 0) process.exit(1);
