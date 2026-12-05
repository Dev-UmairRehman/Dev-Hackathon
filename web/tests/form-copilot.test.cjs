const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the actual mapper offline; no API calls or candidate records are needed.
const source = fs.readFileSync('src/lib/agents/formCopilotAgent.ts', 'utf8');
const moduleObject = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: moduleObject.exports,
  require(name) {
    if (name === '@google/genai') return { Type: {} };
    if (name === '@/lib/gemini') return { isGeminiConfigured: () => false };
    if (name === '@/lib/scraper') return { detectDomainCapability: () => ({ domain: 'linkedin.com', mode: 'copilot_only', automationAllowed: false }) };
    throw new Error(`Unexpected dependency: ${name}`);
  },
});
const profile = {
  personal: { fullName: 'Test Candidate', country: 'Germany', nationality: 'Pakistani' },
  education: [], experience: [], projects: [], skills: [],
  preferences: { workModes: ['remote'], domains: [] },
};
async function map(label, type = 'text', extra = {}, documents = []) {
  const result = await moduleObject.exports.runDynamicFormCopilotAgent({
    url: 'https://www.linkedin.com/jobs/view/4438780446/',
    pageTitle: 'Automation Engineer', pageContextText: '', profile, memory: [], documents,
    fields: [{ id: 'field', name: '', label, placeholder: '', type, required: true, selectorHint: '', ...extra }],
  });
  return result.mappings[0];
}
test('unmatched dropdown asks the user instead of picking the first answer', async () => {
  const result = await map('Work mode', 'select', { options: ['Onsite', 'Hybrid'] });
  assert.equal(result.value, '');
  assert.equal(result.action, 'ask_user');
});
test('matching dropdown retains the verified answer', async () => {
  assert.equal((await map('Work mode', 'select', { options: ['Remote', 'Hybrid'] })).value, 'Remote');
});
test('nationality is distinct from country of residence', async () => {
  assert.equal((await map('Nationality')).value, 'Pakistani');
  assert.equal((await map('Country')).value, 'Germany');
});
const documents = [{ id: 'resume', name: 'resume.pdf', mimeType: 'application/pdf', category: 'resume', hasBinary: true }];
test('unrelated uploads never receive the resume', async () => {
  assert.equal((await map('Work authorization document', 'file', {}, documents)).action, 'manual_upload');
});
test('resume uploads resolve the saved resume', async () => {
  assert.equal((await map('Resume', 'file', {}, documents)).vaultDocId, 'resume');
});
test('passport uploads accepting images never receive the headshot photo', async () => {
  const docsWithPhoto = [
    ...documents,
    { id: 'photo', name: 'Umair_Rehman_Photo.jpg', mimeType: 'image/jpeg', category: 'photo', hasBinary: true },
  ];
  const res = await map('Valid Passport Scan', 'file', { name: 'passport', helperText: 'Accepts: .pdf,image/*' }, docsWithPhoto);
  assert.equal(res.action, 'manual_upload');
  assert.equal(res.vaultDocId, undefined);
});
