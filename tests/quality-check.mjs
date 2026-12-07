import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const html = readFileSync("index.html", "utf8");
const app = readFileSync("app.js", "utf8");
const gas = readFileSync("gas/Code.gs", "utf8");
const css = readFileSync("style.css", "utf8");

assert.match(html, /<!doctype html>/i, "DOCTYPE missing");
assert.match(html, /<html lang="ja">/, "Japanese lang missing");
assert.match(html, /name="viewport"/, "viewport missing");
assert.match(html, /https:\/\/cdn\.ably\.com\/lib\/ably\.min-3\.js/, "Ably SDK missing");

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length, "duplicate HTML id found");
const refs = [...app.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]);
const missing = [...new Set(refs.filter(id => !ids.includes(id)))];
assert.deepEqual(missing, [], "JS references missing HTML IDs");

new vm.Script(app, { filename: "app.js" });
new vm.Script(gas, { filename: "Code.gs" });
assert.match(app, /gasUrl:\s*"https:\/\/script\.google\.com\/macros\/s\/[^"]+\/exec"/, "GAS /exec URL must be configured");
assert.match(app, /AblyPubSub\.createClient/, "Ably Pub/Sub v3 device client missing");
assert.match(app, /if\(!state\.pc \|\| !state\.pc\.remoteDescription\)\s*\{\s*if\(state\.pendingIce\.length<64\)state\.pendingIce\.push\(d\.candidate\)/, "ICE arriving while an incoming call is ringing must be queued");
assert.doesNotMatch(app, /Ably\.Realtime|ably\.min-2/, "legacy Ably v2 API detected");
assert.doesNotMatch(app, /ABLY_API_KEY|SECRET/i, "secret-like key name found in frontend");
assert.match(app, /stun:stun\.l\.google\.com/, "STUN config missing");
assert.doesNotMatch(app, /turns?:/i, "TURN URL unexpectedly configured");
assert.ok(app.includes('channels.get("call:"+room)'), "room-scoped channel construction missing");
assert.match(gas, /getScriptProperties\(\)\.getProperty\("ABLY_API_KEY"\)/, "GAS must read API key from Script Properties");
assert.match(gas, /separator\s*=\s*apiKey\s*\?\s*apiKey\.indexOf\(":"\)/, "API key must be split at its first colon");
assert.ok(!gas.includes("[A-Za-z0-9._-]+:"), "API key secret must not be restricted to a guessed charset");
assert.match(gas, /Authorization:\s*"Basic "\s*\+\s*Utilities\.base64Encode\(apiKey\)/, "Ably request must use server-side Basic authentication");
assert.match(gas, /ttl:\s*900000/, "15-minute token TTL missing");
assert.match(css, /@media\(max-width:620px\)/, "mobile layout rule missing");

console.log("Static quality checks passed.");
console.log(`HTML IDs: ${ids.length}; JavaScript ID references: ${refs.length}`);
