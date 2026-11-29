// lib/held-leads.js — what happens after a lead is stored for a SUSPENDED
// business (api/lead.js, hold mode).
//
// The lead itself is already in the database with leads.held_at set. Nothing
// about it leaves the system: no owner email with its details, no Telegram
// alert with its details, no customer auto-reply. What the business gets is:
//
//   - ONE short Telegram message per held lead to every bound phone, with no
//     personal data ("A new lead just submitted your form..."), capped at
//     HELD_NOTICES_PER_HOUR per business so a busy form cannot flood a chat;
//   - at most ONE email per business per UTC day to the owner address, which
//     carries a COUNT and nothing else.
//
// Both go through lib/lifecycle-notify.js, so every attempt is logged and a
// failure alerts the operator. Nothing here throws and nothing here can
// change the HTTP response.

import * as dbApi from './db.js';
import { sendMessage } from './tg.js';
import { sendMail } from './mail.js';
import { sendLifecycleEmail } from './notify.js';
import { sendOwnerNotice } from './lifecycle-notify.js';
import { ownerNotice } from './lifecycle-text.js';
import { heldLeadCount, suspendedKeyboard } from './service-status.js';
import { heldLeadsText, heldListKeyboard, leadDetailKeyboard, renderAlert } from './content.js';
import { HELD_NOTICES_PER_HOUR } from './lifecycle-config.js';

export const HELD_IO = {
  getBusinessById: dbApi.getBusinessById,
  listHeldLeads: dbApi.listHeldLeads,
  listBusinessChatsDetailed: dbApi.listBusinessChatsDetailed,
  countHeldLeads: dbApi.countHeldLeads,
  lastBusinessEventAt: dbApi.lastBusinessEventAt,
  addBusinessEvent: dbApi.addBusinessEvent,
  hitRateLimit: dbApi.hitRateLimit,
  clearRateLimit: dbApi.clearRateLimit,
  sendMessage,
  sendMail,
  sendLifecycleEmail,
};

/** Returns { telegram, email }: each 'sent' | 'limited' | 'failed' | 'none'. */
export async function announceHeldLead({ business, firstName = null, now = Date.now() }, io = HELD_IO) {
  const out = { telegram: 'none', email: 'none' };
  const dateKey = new Date(now).toISOString().slice(0, 10);
  // The tenant row carries no billing columns; the words of the notice (why
  // the service is suspended) and the held count (since when) need them.
  let full = business;
  try { full = (await io.getBusinessById(business.id)) || business; } catch { full = business; }
  full = { ...full, owner_email: business.owner_email };
  try {
    // Fails CLOSED: when the counter cannot be read, no message is sent. The
    // lead is safe in the database either way, and /status shows the count.
    let within = false;
    try { within = await io.hitRateLimit(`held:tg:${business.id}`, 3600, HELD_NOTICES_PER_HOUR); } catch { within = false; }
    if (!within) {
      out.telegram = 'limited';
    } else {
      const rows = await io.listBusinessChatsDetailed(business.id);
      if (rows.length) {
        const r = await sendOwnerNotice(io, {
          business: full, rows, notice: ownerNotice('held_lead', { business: full, now, firstName }), instance: now, email: false, dateKey,
          keyboard: suspendedKeyboard,
        });
        out.telegram = r.phonesOk > 0 ? 'sent' : 'failed';
      }
    }
  } catch (e) {
    console.error('held_notice_failed', (e && e.code) || 'no_code');
    out.telegram = 'failed';
  }

  try {
    if (!business.owner_email) return out;
    let first = false;
    try { first = await io.hitRateLimit(`held:mail:${business.id}`, 86400, 1); } catch { first = false; }
    if (!first) { out.email = 'limited'; return out; }
    const held = (await heldLeadCount(full, io)) || 1;
    const r = await sendOwnerNotice(io, {
      business: full, rows: [],
      notice: ownerNotice('held_summary', { business: full, now, held }), instance: dateKey, dateKey,
    });
    out.email = r.email === 'sent' ? 'sent' : 'failed';
  } catch (e) {
    console.error('held_email_failed', (e && e.code) || 'no_code');
    out.email = 'failed';
  }
  return out;
}

/** The page size of /leads, and of the second message of a reactivation. */
const HELD_PAGE = 5;

/**
 * The SECOND message of a reactivation: the requested leads themselves, to
 * every bound phone, in /leads' own format and pagination and with the normal
 * role keyboard under the LAST message. It is the owner's reward for coming
 * back, so it is not rate limited and it is not a notice: it is the list.
 *
 * Only the leads held in THIS suspension are here (scoped by the suspension
 * round), so an older held row from a previous one is not replayed. When
 * there are none, nothing is sent: the caller already knows the count.
 *
 * Returns 'sent' | 'none' | 'failed'. Never throws.
 */
export async function sendHeldLeadsToPhones({ business, rows = null, now = Date.now() }, io = HELD_IO) {
  try {
    const phones = Array.isArray(rows) ? rows : (await io.listBusinessChatsDetailed(business.id)) || [];
    if (!phones.length) return 'none';
    const io2 = { countHeldLeads: io.countHeldLeads, lastBusinessEventAt: io.lastBusinessEventAt };
    const since = io2.lastBusinessEventAt
      ? await io2.lastBusinessEventAt(business.id, 'suspension').catch(() => null)
      : null;
    const leads = await io.listHeldLeads(business.id, { sinceIso: since, limit: HELD_PAGE });
    if (!leads.length) return 'none';
    const total = (await heldLeadCount(business, io2)) || leads.length;
    // Item A5: ONE held lead is already a detail — show all of it at once,
    // with Back to /leads, instead of a one-row list the owner has to tap.
    const single = leads.length === 1;
    const full = single ? ((await io.getBusinessById(business.id).catch(() => null)) || business) : null;
    const detailLead = single ? leads[0] : null;
    const detailText = single ? renderAlert({ business: full, lead: detailLead, view: 'new' }) : null;
    const detailMarkup = single ? leadDetailKeyboard('new', detailLead.id, 0, detailLead, false) : null;
    let ok = 0;
    for (let i = 0; i < phones.length; i++) {
      const chatId = phones[i].tg_chat_id;
      const r = single
        ? await io.sendMessage(chatId, detailText, detailMarkup).catch(() => ({ ok: false }))
        : await io.sendMessage(chatId, heldLeadsText(leads, now, total), heldListKeyboard(leads, 0, total > leads.length, false)).catch(() => ({ ok: false }));
      if (r && r.ok) ok++;
    }
    // The role keyboard comes back with the FIRST message of the reactivation;
    // this one carries the lead buttons of the held list (or, for one lead,
    // its detail actions) — no persistent keyboard in either case.
    return ok > 0 ? 'sent' : 'failed';
  } catch (e) {
    console.error('held_release_failed', (e && e.code) || 'no_code');
    return 'failed';
  }
}
