import crypto from 'node:crypto'
import { sendText, userManager } from '#helper'
import { isJidGroup } from 'baileys'

function parsePollInput(input = '') {
  const parts = input
    .split('|')
    .map(s => s.trim())
    .filter(Boolean)

  const title = parts.shift() || ''
  const options = parts

  return { title, options }
}

async function handler({ m, jid, text, sock }) {
  // ===== GROUP ONLY =====
  if (!isJidGroup(jid)) {
    return sendText(sock, jid, 'khusus grup', m)
  }

  if (!text?.trim()) {
    return sendText(sock, jid, 'format: hpoll judul|opsi1|opsi2|opsi3', m)
  }

  // ===== GET METADATA (cache -> fallback) =====
  let metadata
  try {
    metadata = await sock.ws?.config?.cachedGroupMetadata?.(jid)
  } catch {}
  if (!metadata) metadata = await sock.groupMetadata(jid)

  const senderId = m.senderId

  // ===== ADMIN / TRUSTED CHECK =====
  const isAdmin = metadata.participants.some(p =>
    (p.id === senderId && p.admin) || metadata.owner === senderId
  )
  const isTrusted = userManager?.trustedJids?.has(senderId)

  if (!isAdmin && !isTrusted) {
    return sendText(sock, jid, 'khusus admin atau trusted user', m)
  }

  // ===== PARSE INPUT =====
  const { title, options } = parsePollInput(text)

  if (!title) {
    return sendText(sock, jid, 'judulnya jangan kosong ya honey 😭\nformat: hpoll judul|opsi1|opsi2', m)
  }

  if (options.length < 2) {
    return sendText(
      sock,
      jid,
      'opsinya minimal 2 ya sayang 😭\ncontoh: hpoll absen|hadir|sakit',
      m
    )
  }

  // (opsional) batasi opsi biar aman
  const safeOptions = options.slice(0, 12)

  // ===== HIDETAG MEMBERS =====
  const members = metadata.participants.map(p => p.id)

  // ===== SEND POLL HIDETAG =====
  await sock.relayMessage(
    jid,
    {
      messageContextInfo: {
        messageSecret: crypto.randomBytes(32).toString('base64'),
      },
      pollCreationMessageV3: {
        contextInfo: {
          mentionedJid: members,
        },
        options: safeOptions.map(opt => ({ optionName: opt })),
        name: title,
        selectableOptionsCount: 1,
      },
    },
    {
      additionalNodes: [
        {
          tag: 'meta',
          attrs: { polltype: 'creation' },
        },
      ],
    }
  )
}

handler.pluginName = 'hidetag-poll'
handler.command = ['hpoll']
handler.category = ['group']
handler.deskripsi = 'polling hidetag (format: judul|opsi1|opsi2|...) admin & trusted'
handler.meta = {
  fileName: 'group-hidetag-poll.js',
  version: '1.1',
  author: 'Kado',
}

export default handler