import { reply } from '#simple'
import { userManager } from '#helper'
import { downloadMediaMessage } from 'baileys'

function extractCode(text = "") {
    const block = text.match(/```(?:js)?\n?([\s\S]*?)```/i)
    if (block) return block[1].trim()

    return text
        .split('\n')
        .filter(line => !line.trim().startsWith('//'))
        .join('\n')
        .trim()
}

/** @param {import('../type/plugin.js').HandlerParams} */
async function handler({ sock, jid, text, m, q }) {

    if (!userManager?.trustedJids?.has?.(m.senderId)) return
    if (!q) return reply(sock, m, 'reply ke pesan berisi kode')

    let raw = ""

    // ==============================
    // SUPPORT FROM ME MESSAGE
    // ==============================

    const msg = q.message || q.msg || {}

    raw =
        q.text ||
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        ""

    // support document file
    if (!raw && msg.documentMessage) {
        try {
            const buffer = await downloadMediaMessage(q, "buffer")
            raw = buffer.toString()
        } catch {}
    }

    if (!raw) return reply(sock, m, "tidak ada kode")

    const code = extractCode(raw)
    if (!code) return reply(sock, m, "kode kosong")

    try {
        const AsyncFunction =
            Object.getPrototypeOf(async function () { }).constructor

        const run = new AsyncFunction(
            "sock",
            "jid",
            "m",
            "reply",
            `
            "use strict";
            ${code}
            `
        )

        await run(sock, jid, m, (msg) => reply(sock, m, msg))

    } catch (e) {
        await reply(
            sock,
            m,
            "ERROR:\n" + (e?.stack || e?.message || String(e))
        )
    }
}

handler.pluginName = 'execute js code'
handler.command = ['run']
handler.category = ['developer']
handler.description = 'execute js code (support fromMe)'
handler.meta = {
    fileName: 'developer-run.js',
    version: '1.5.0',
    author: 'Kado'
}

export default handler