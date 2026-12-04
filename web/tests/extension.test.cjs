const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('restricted platform fill handler refuses automation even when invoked directly', async () => {
  const elements = new Map();
  const context = vm.createContext({
    document: { getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        value: '', style: {}, classList: { add() {}, remove() {} },
        addEventListener(event, handler) { this[event] = handler; },
      });
      return elements.get(id);
    } },
    chrome: { storage: { local: { get(_keys, cb) { cb({}); } }, onChanged: { addListener() {} } } },
    setTimeout, clearTimeout,
    fetch() { throw new Error('Restricted fill attempted a network request'); },
  });
  vm.runInContext(fs.readFileSync('../extension/sidepanel.js', 'utf8'), context);
  vm.runInContext('currentTabId = 1; lastResponse = { capability: { mode: "copilot_only", automationAllowed: false } };', context);
  await elements.get('fillBtn').click();
  assert.match(elements.get('statusBox').textContent, /Complete the application manually/);
});
