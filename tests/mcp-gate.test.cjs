const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const route = fs.readFileSync(path.join(root, 'app/api/mcp-transport/[transport]/route.ts'), 'utf8');

test('MCP transport refuses anonymous callers before schema introspection', () => {
  const gate = route.indexOf('await authorizeMcpRequest(keystoneContext, request, body);');
  const schema = route.indexOf('await getGraphQLSchema(');
  assert.ok(gate > 0 && schema > gate, 'gate runs before getGraphQLSchema');
  assert.match(route, /if \(authorization instanceof Response\) return authorization;/);
});

test('MCP transport forwards only the headers the gate returns (cookie or bearer), never the raw cookie', () => {
  assert.match(route, /const auth = authorization\.forwardHeaders;/);
  assert.doesNotMatch(route, /request\.headers\.get\('cookie'\)/);
});
