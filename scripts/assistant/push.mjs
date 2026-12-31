#!/usr/bin/env node
/**
 * Sends the shop's assistants to Assistant.API: every definition in definitions/ (system prompt, output schema,
 * settings) as a new active version, and every file in knowledge/ as a knowledge document. The knowledge goes first,
 * so an assistant never becomes active before the document it reads from is there. A definition that is the same as
 * the version already active is left alone, so running this twice changes nothing.
 *
 *   ASSISTANT_ADMIN_URL=http://127.0.0.1:15007/assistant/v1 node scripts/assistant/push.mjs
 *   node scripts/assistant/push.mjs --dry-run          what would be sent, without a single request
 *   node scripts/assistant/push.mjs --dry-run --full   the same, with every body written out
 *
 * ASSISTANT_ADMIN_URL     the service's address up to and including /assistant/v1
 * ASSISTANT_ADMIN_COOKIE  optional: the Cookie header of a signed-in admin, when not calling from inside the cluster
 * ASSISTANT_DOMAIN        the shop the service works for (X-Requester-Domain); printmeart.nl when not given
 *
 * No dependencies: Node 18 or newer.
 */
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dryRun = process.argv.includes('--dry-run');
const full = process.argv.includes('--full');
const baseUrl = (process.env.ASSISTANT_ADMIN_URL ?? '').replace(/\/+$/, '');
const domain = process.env.ASSISTANT_DOMAIN || 'printmeart.nl';
const cookie = process.env.ASSISTANT_ADMIN_COOKIE || '';

if (!dryRun && !baseUrl) {
  console.error('Set ASSISTANT_ADMIN_URL, for example http://127.0.0.1:15007/assistant/v1 (or use --dry-run).');
  process.exit(1);
}

const headers = { 'Content-Type': 'application/json', 'X-Requester-Domain': domain, ...(cookie ? { Cookie: cookie } : {}) };
const address = (path) => `${baseUrl || '<ASSISTANT_ADMIN_URL>'}/admin/${path}`;

/** The files of a folder with this ending, by name */
async function filesIn(folder, ending) {
  const names = await readdir(join(here, folder)).catch(() => []);
  return names
    .filter((name) => extname(name) === ending)
    .sort()
    .map((name) => join(here, folder, name));
}

/** The same JSON whatever the order of its keys: the service may hand a definition back in another order */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

async function call(method, path, body) {
  const response = await fetch(address(path), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${address(path)} answered ${response.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

/** What a dry run says of a body: long texts by their length, unless --full */
function shown(body) {
  if (full) return JSON.stringify(body, null, 2);
  const short = Object.fromEntries(
    Object.entries(body).map(([key, value]) => [key, typeof value === 'string' && value.length > 200 ? `${value.slice(0, 80).replace(/\s+/g, ' ')}… (${value.length} characters)` : value]),
  );
  return JSON.stringify(short, null, 2);
}

function announce(method, path, body) {
  console.log(`\n${method} ${address(path)}`);
  console.log(`X-Requester-Domain: ${domain}${cookie ? '\nCookie: (set)' : ''}`);
  console.log(shown(body));
}

/** A knowledge file as the service takes it: its name is the source id, its first heading the title */
async function knowledgeOf(file) {
  const body = (await readFile(file, 'utf8')).trim();
  const title = /^#\s+(.+)$/m.exec(body)?.[1].trim() ?? basename(file, extname(file));
  return { type: 'knowledge', sourceId: basename(file, extname(file)), language: null, title, body };
}

/** A definition file as a new version; it must name the same key as its file and hold all four parts */
async function definitionOf(file) {
  const definition = JSON.parse(await readFile(file, 'utf8'));
  const key = basename(file, '.json');
  if (definition.key !== key) throw new Error(`${file}: "key" is "${definition.key}", the file is named ${key}`);
  for (const part of ['model', 'systemPrompt', 'outputSchema', 'settings']) {
    if (definition[part] === undefined || definition[part] === null || definition[part] === '') throw new Error(`${file}: "${part}" is missing`);
  }
  const { model, systemPrompt, outputSchema, settings, note = null } = definition;
  return { key, version: { model, systemPrompt, outputSchema, settings, note, activate: true } };
}

/** The active version says the same as the file: model, prompt, schema and settings (the note is only a remark) */
function sameAsActive(active, version) {
  return (
    !!active &&
    active.model === version.model &&
    active.systemPrompt === version.systemPrompt &&
    canonical(active.outputSchema) === canonical(version.outputSchema) &&
    canonical(active.settings) === canonical(version.settings)
  );
}

async function pushKnowledge(file) {
  const document = await knowledgeOf(file);
  if (dryRun) return announce('PUT', 'documents', document);
  const saved = await call('PUT', 'documents', document);
  console.log(`knowledge ${document.sourceId}: saved (document ${saved?.id ?? '?'}, ${document.body.length} characters)`);
}

async function pushDefinition(file) {
  const { key, version } = await definitionOf(file);
  const path = `assistants/${encodeURIComponent(key)}/versions`;
  if (dryRun) {
    announce('POST', path, version);
    console.log('(skipped when the active version already says the same)');
    return;
  }
  const versions = (await call('GET', path)) ?? [];
  const active = versions.find((candidate) => candidate.isActive);
  if (sameAsActive(active, version)) {
    console.log(`assistant ${key}: version ${active.version} is active and the same, nothing sent`);
    return;
  }
  const created = await call('POST', path, version);
  console.log(`assistant ${key}: version ${created?.version ?? '?'} created and active`);
}

try {
  const knowledge = await filesIn('knowledge', '.md');
  const definitions = await filesIn('definitions', '.json');
  if (dryRun) console.log(`Dry run: ${knowledge.length} knowledge document(s) and ${definitions.length} definition(s) would be sent. Nothing is sent.`);
  for (const file of knowledge) await pushKnowledge(file);
  for (const file of definitions) await pushDefinition(file);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
