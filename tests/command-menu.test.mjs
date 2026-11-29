#!/usr/bin/env node
// tests/command-menu.test.mjs — Gate CM (item 2, 2026-11-29).
// HARNESS: pure builders plus a fake io. No database, no network.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let total = 0, failed = 0;
const line = (ok, id, what, d = '') => {
  total++; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(id).padEnd(4)}${String(what)}${d ? '  ' + String(d).replace(/\s+/g, ' ').slice(0, 110) : ''}`);
};

const CM = await import('../lib/command-menu.js');

/* CM1: the three lists and their order. */
{
  const active = CM.commandMenuFor({});
  const off = CM.commandMenuFor({ off: true });
  const operator = CM.commandMenuFor({ operator: true });
  const ok = active.map((c) => c.command).join(',') === 'leads,invite,recipients,remove_lead,status,help'
    && active.some((c) => c.command === 'status' && c.description === 'your service and billing')
    && off.length === 1 && off[0].command === 'status'
    && operator.map((c) => c.command).join(',') === 'businesses,invite,help,id';
  line(ok, 'CM1', 'active owners: full menu; off owners: /status only; operator unchanged',
    `${CM.menuNames(active)} | ${CM.menuNames(off)} | ${CM.menuNames(operator)}`);
}

/* CM2: a successful set uses a chat scope and carries no other payload. */
{
  const calls = [];
  const io = {
    setMyCommands: async (commands, extra) => { calls.push({ commands, extra }); return { ok: true }; },
    addBusinessEvent: async () => { throw new Error('must not log a success'); },
    hitRateLimit: async () => true,
    operatorAlarm: async () => { throw new Error('must not alarm on success'); },
  };
  const r = await CM.syncChatMenu({ chatId: 5550000000000001, businessId: 'biz', off: true }, io);
  const ok = r.ok && calls.length === 1
    && JSON.stringify(calls[0].extra) === JSON.stringify({ scope: { type: 'chat', chat_id: 5550000000000001 } })
    && CM.menuNames(calls[0].commands) === '/status';
  line(ok, 'CM2', 'sync sets a chat-scoped menu for the current state', JSON.stringify(calls[0]?.extra));
}

/* CM3: a failure logs one business event and alarms once per business/day.
   No chat id, phone or address appears in the alarm text. */
{
  const events = [], alarms = [];
  const io = {
    setMyCommands: async () => ({ ok: false, status: 429 }),
    addBusinessEvent: async (row) => { events.push(row); },
    hitRateLimit: async () => true,
    operatorAlarm: async (a) => { alarms.push(a); },
  };
  const r = await CM.syncChatMenu({ chatId: 5550000000000002, businessId: 'biz', off: true }, io);
  const ok = !r.ok && r.errorClass === 'http_429' && events.length === 1
    && events[0].type === 'command_menu' && events[0].status === 'failed'
    && alarms.length === 1 && /http_429/.test(alarms[0].text)
    && !/5550000000000002|@|\+1\d/.test(JSON.stringify(alarms));
  line(ok, 'CM3', 'failed set: one event, one PII-free operator alarm', JSON.stringify(events));
}

/* CM4: a thrown set and a spent daily claim never crash or re-alarm. */
{
  let alarms = 0;
  const io = {
    setMyCommands: async () => { throw new Error('network'); },
    addBusinessEvent: async () => {},
    hitRateLimit: async () => false,
    operatorAlarm: async () => { alarms++; },
  };
  const r = await CM.syncChatMenu({ chatId: 5550000000000003, businessId: 'biz' }, io);
  line(!r.ok && r.errorClass === 'exception' && alarms === 0, 'CM4',
    'thrown set and spent daily claim: no crash, no second alarm', r.errorClass);
}

/* CM5: every transition and the daily reconcile are wired to the helper. */
{
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const status = src('lib/service-status.js'), ops = src('lib/billing-ops.js'), tg = src('api/tg.js');
  const script = src('scripts/tg-commands.mjs');
  const ok = (status.match(/syncMenus\(/g) || []).length >= 4
    && /io\.syncChatMenus\(business\.id, rows, off\)/.test(ops)
    && /io\.syncChatMenus\(business\.id, rows, off\)/.test(ops)
    && /syncChatMenu\(\{ chatId, businessId, off \}/.test(tg)
    && /ACTIVE_OWNER_COMMANDS/.test(script);
  line(ok, 'CM5', 'suspend/terminate/reactivate, daily reconcile and bind are wired',
    `statusCalls=${(status.match(/syncMenus\(/g) || []).length}`);
}

console.log('');
console.log(`${total - failed}/${total} passed${failed ? ` — ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
