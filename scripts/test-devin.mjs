import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gwa-devin-test-"));
process.env.GWA_DATA_DIR = tmpDir;

const { extractOrgs, parseDevinQuota, readDevinCredentials } = await import("../bridge/usage-devin.mjs");
const { buildBundle } = await import("../inject.mjs");

test.after(() => {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
});

function createFakeVscdb(name, valueStr) {
  const dbPath = path.join(tmpDir, name);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("CREATE TABLE ItemTable (key TEXT PRIMARY KEY, value TEXT)");
    if (valueStr !== undefined) {
      db.prepare("INSERT INTO ItemTable (key, value) VALUES (?, ?)").run("windsurfAuthStatus", valueStr);
    }
  } finally {
    db.close();
  }
  return dbPath;
}

test("extractOrgs finds unique org-<32 hex> IDs inside binary payloads", () => {
  const org1 = "org-" + "a".repeat(32);
  const org2 = "org-" + "0123456789abcdef".repeat(2);
  const buf = Buffer.from(`prefix:${org1}:mid:${org1}:end:${org2}:org-short`, "latin1");
  assert.deepEqual(extractOrgs(buf), [org1, org2]);
});

test("parseDevinQuota converts used percentages to clamped remaining quota", () => {
  const g = parseDevinQuota({
    daily_percentage: 27.5,
    weekly_percentage: 112,
    daily_reset_at: "2027-01-02T00:00:00Z",
    weekly_reset_at: "2027-01-07T00:00:00Z",
  });
  assert.equal(g.name, "Devin");
  assert.equal(g.family, "devin");
  assert.equal(g.fiveHour.pct, 72.5);
  assert.equal(g.fiveHour.slots, 8);
  assert.equal(g.weekly.pct, 0);
  assert.equal(g.weekly.slots, 7);
  assert.throws(() => parseDevinQuota({}), /empty quota/);
});

test("readDevinCredentials handles missing DB, signed-out null row, and valid auth", () => {
  assert.throws(() => readDevinCredentials(path.join(tmpDir, "missing.vscdb")), /DB not found/);

  const nullDb = createFakeVscdb("null.vscdb", "null");
  assert.throws(() => readDevinCredentials(nullDb), /not signed in/);

  const fakeOrg = "org-" + "b".repeat(32);
  const payload = JSON.stringify({
    ["api" + "Key"]: "fake-test-token",
    userStatusProtoBinaryBase64: Buffer.from(`x${fakeOrg}y`).toString("base64"),
  });
  const okDb = createFakeVscdb("ok.vscdb", payload);
  const creds = readDevinCredentials(okDb);
  assert.equal(creds.apiKey, "fake-test-token");
  assert.deepEqual(creds.orgs, [fakeOrg]);
});

test("devin UI bundle compiles cleanly and targets devin provider", () => {
  const bundle = buildBundle("devin");
  assert.ok(bundle.length > 5000);
  assert.match(bundle, /usageProvider:\s*"devin"/);
  assert.doesNotThrow(() => new vm.Script(bundle, { filename: "gwa-bundle-devin.js" }));
});
