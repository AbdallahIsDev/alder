// lib/command-menu.js — the bot's command menu, scoped to ONE chat (item 2).
//
// Telegram's default menu is what a private chat sees until a chat-scoped menu
// is set. We use BotCommandScopeChat so a suspended or terminated owner sees
// only /status while an active owner keeps the full list. The operator list is
// unchanged. Every transition and every bind re-sets the scope; the daily job
// reconciles all bound chats. A failed set is logged and alerts the operator
// once per business per UTC day, and never throws into a state change.

import { deliverOperatorAlarm } from './operator-alarm.js';

/** Active owner: every owner command, in this order. /id stays unlisted. */
export const ACTIVE_OWNER_COMMANDS = Object.freeze([
  { command: 'leads', description: 'Your latest requests' },
  { command: 'invite', description: 'Connect another phone' },
  { command: 'recipients', description: 'Who receives alerts' },
  { command: 'remove_lead', description: 'Remove a request' },
  { command: 'status', description: 'your service and billing' },
  { command: 'help', description: 'How this works' },
]);

/** Suspended or terminated owner: one command, one reason to stay in touch. */
export const RESTRICTED_OWNER_COMMANDS = Object.freeze([
  { command: 'status', description: 'your service and billing' },
]);

/** The operator chat's list: unchanged by this round. */
export const OPERATOR_COMMANDS = Object.freeze([
  { command: 'businesses', description: 'Businesses: phones, leads, suspend' },
  { command: 'invite', description: 'Invite or replace a phone' },
  { command: 'help', description: 'Operator commands' },
  { command: 'id', description: "This chat's ID" },
]);

export function commandMenuFor({ operator = false, off = false } = {}) {
  if (operator) return OPERATOR_COMMANDS;
  return off ? RESTRICTED_OWNER_COMMANDS : ACTIVE_OWNER_COMMANDS;
}

export const menuNames = (commands) => (commands || []).map((c) => '/' + c.command).join(', ');

/** Error class of a failed Telegram call, without the failure text. */
export function menuErrorClass(result, error) {
  if (error) return 'exception';
  const status = result && result.status;
  if (typeof status === 'number') return `http_${status}`;
  return typeof status === 'string' && status ? status.slice(0, 40) : 'unknown';
}

/**
 * Set one chat's scope. All I/O is in `io` so a test can pass fakes:
 *   io.setMyCommands(commands, { scope })
 *   io.addBusinessEvent({ businessId, type, channel, status, errorClass })
 *   io.hitRateLimit(key, windowSeconds, max)
 *   io.operatorAlarm({ text, dateKey })   (same shape as deliverOperatorAlarm)
 * Never throws: a failed menu must never block a suspend, bind or daily run.
 */
export async function syncChatMenu({ chatId, businessId = null, off = false, operator = false, dateKey = null }, io) {
  const commands = commandMenuFor({ operator, off });
  const scope = { type: 'chat', chat_id: Number(chatId) };
  let result = null, error = null;
  try { result = await io.setMyCommands(commands, { scope }); } catch (e) { error = e; }
  const ok = !error && !!result && result.ok === true;
  if (ok) return { ok: true, commands: commands.length };
  const errorClass = menuErrorClass(result, error);
  try {
    if (io.addBusinessEvent && businessId) {
      await io.addBusinessEvent({ businessId, type: 'command_menu', channel: 'telegram', status: 'failed', errorClass });
    }
  } catch { /* the notice log is best effort */ }
  try {
    let first = false;
    if (io.hitRateLimit && businessId) first = await io.hitRateLimit(`cmdmenu:${businessId}`, 86400, 1);
    if (first && io.operatorAlarm) {
      const day = dateKey || new Date().toISOString().slice(0, 10);
      // No chat id, phone, name or address: just the fixed failure class.
      await io.operatorAlarm({ text: `Command menu not updated: ${errorClass}.`, dateKey: day, keyPrefix: `cmdmenu:${businessId}` });
    }
  } catch { /* one alert a day at most, and never a crash */ }
  return { ok: false, errorClass };
}
