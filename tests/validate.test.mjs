import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function unquote(v) {
  v = v.trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

// Minimal front matter parser: simple `key: value`, quoted values, folded (>) and literal (|) blocks.
export function parseFrontMatter(text) {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return null;
  const lines = m[1].split(/\r?\n/);
  const data = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+):[ \t]*(.*)$/);
    if (!kv) continue;
    const [, key, rest] = kv;
    const block = rest.match(/^([>|])[+-]?$/);
    if (block) {
      const parts = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || !lines[i + 1].trim())) parts.push(lines[++i].trim());
      data[key] = (block[1] === '>' ? parts.join(' ') : parts.join('\n')).trim();
    } else if (rest === '') {
      const parts = [];
      while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) parts.push(lines[++i].trim());
      data[key] = parts.join(' ');
    } else {
      data[key] = unquote(rest);
    }
  }
  return { data, body: text.replace(/^\uFEFF/, '').slice(m[0].length) };
}

const files = walk(root).map((p) => path.relative(root, p).split(path.sep).join('/'));
const manifests = files.filter((f) => f.endsWith('.json') && f.includes('.claude-plugin/'));
const pluginJsons = files.filter((f) => /^plugins\/[^/]+\/\.claude-plugin\/plugin\.json$/.test(f));
const skillFiles = files.filter((f) => /^plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/.test(f));

describe('front matter parser', () => {
  test('handles quoted, plain and folded values', () => {
    const r = parseFrontMatter('---\nname: "a-b"\ndescription: >\n  one\n  two\nx: \'q\'\n---\nbody\n');
    assert.equal(r.data.name, 'a-b');
    assert.equal(r.data.description, 'one two');
    assert.equal(r.data.x, 'q');
    assert.equal(r.body.trim(), 'body');
  });
  test('returns null without front matter', () => {
    assert.equal(parseFrontMatter('# hi\n'), null);
  });
});

describe('manifests', () => {
  test('repo has a marketplace and at least one plugin', () => {
    assert.ok(fs.existsSync(path.join(root, '.claude-plugin/marketplace.json')), 'missing marketplace.json');
    assert.ok(pluginJsons.length > 0, 'no plugin.json found');
  });

  for (const f of manifests) {
    test(`${f} parses as a JSON object`, () => {
      const j = readJson(f);
      assert.equal(typeof j, 'object');
      assert.ok(j && !Array.isArray(j));
    });
  }

  describe('marketplace.json', () => {
    const mp = readJson('.claude-plugin/marketplace.json');
    test('has name and owner', () => {
      assert.match(mp.name, KEBAB, 'marketplace name must be kebab-case');
      assert.ok(mp.owner && typeof mp.owner.name === 'string' && mp.owner.name, 'owner.name required');
    });
    test('plugins is a non-empty array with unique names', () => {
      assert.ok(Array.isArray(mp.plugins) && mp.plugins.length > 0);
      const names = mp.plugins.map((p) => p.name);
      assert.equal(new Set(names).size, names.length, `duplicate plugin names: ${names}`);
    });
    for (const p of mp.plugins) {
      test(`entry "${p.name}" is valid`, () => {
        assert.match(p.name, KEBAB);
        assert.ok(p.source, 'source required');
        if (typeof p.source === 'string') {
          assert.ok(p.source.startsWith('./'), 'relative source must start with ./');
          assert.ok(!p.source.split('/').includes('..'), 'source must not escape the repo');
          const dir = path.join(root, p.source);
          assert.ok(fs.existsSync(dir), `source path ${p.source} does not exist`);
          const pj = path.join(dir, '.claude-plugin/plugin.json');
          assert.ok(fs.existsSync(pj), `${p.source}/.claude-plugin/plugin.json missing`);
          assert.equal(JSON.parse(fs.readFileSync(pj, 'utf8')).name, p.name, 'plugin.json name must match marketplace entry');
        } else {
          assert.equal(typeof p.source, 'object');
          assert.equal(typeof p.source.source, 'string');
        }
      });
    }
    test('every plugin directory is listed in the marketplace', () => {
      const listed = new Set(mp.plugins.filter((p) => typeof p.source === 'string').map((p) => path.posix.normalize(p.source).replace(/^\.\//, '')));
      for (const f of pluginJsons) {
        const dir = f.replace(/\/\.claude-plugin\/plugin\.json$/, '');
        assert.ok(listed.has(dir), `${dir} is not listed in marketplace.json`);
      }
    });
  });

  describe('plugin.json', () => {
    for (const f of pluginJsons) {
      test(`${f} has a kebab-case name matching its directory`, () => {
        const j = readJson(f);
        assert.equal(typeof j.name, 'string');
        assert.match(j.name, KEBAB);
        assert.equal(j.name, f.split('/')[1]);
      });
    }
  });
});

describe('skills', () => {
  test('at least one SKILL.md exists', () => {
    assert.ok(skillFiles.length > 0);
  });

  for (const f of skillFiles) {
    describe(f, () => {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      const fm = parseFrontMatter(text);
      const dirName = f.split('/')[3];

      test('starts with YAML front matter containing name and description', () => {
        assert.ok(text.replace(/^\uFEFF/, '').startsWith('---'), 'must start with ---');
        assert.ok(fm, 'front matter not closed');
        assert.ok(fm.data.name, 'name missing');
        assert.ok(fm.data.description, 'description missing');
      });

      test('name is valid', () => {
        const n = fm.data.name;
        assert.match(n, KEBAB, 'name must be kebab-case');
        assert.ok(n.length <= 64, 'name longer than 64 chars');
        assert.ok(!/claude|anthropic/i.test(n), 'name must not contain claude or anthropic');
        assert.equal(n, dirName, 'name must match directory name');
      });

      test('description is valid', () => {
        const d = fm.data.description;
        assert.ok(d.trim().length > 0, 'description empty');
        assert.ok(d.length <= 1024, `description is ${d.length} chars (max 1024)`);
        assert.ok(!/[<>]/.test(d), 'description must not contain angle brackets');
      });

      test('body is not empty', () => {
        assert.ok(fm.body.trim().length > 0);
      });

      test('relative links and references resolve', () => {
        const dir = path.dirname(path.join(root, f));
        const refs = new Set();
        const noCode = fm.body.replace(/```[\s\S]*?```/g, '');
        for (const m of noCode.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
          const t = m[1];
          if (/^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(t)) continue;
          refs.add(t.split('#')[0].split('?')[0]);
        }
        for (const m of noCode.matchAll(/`((?:\.\/)?(?:references|scripts|assets|templates|examples)\/[^`\s]+\.[A-Za-z0-9]+)`/g)) refs.add(m[1]);
        for (const r of refs) {
          if (!r) continue;
          assert.ok(fs.existsSync(path.resolve(dir, r)), `broken reference: ${r}`);
        }
      });
    });
  }
});
