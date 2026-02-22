import { sendText, tag } from '#helper'
import { isJidGroup } from 'baileys'

const delay = ms => new Promise(r => setTimeout(r, ms))

async function handler({ m, q, jid, sock }) {
    if (!isJidGroup(jid)) return sendText(sock, jid, 'khusus grup', m)

    const metadata = await sock.groupMetadata(jid)
    const senderId = m.senderId
    const participants = metadata?.participants || []

    const isAdmin =
        metadata?.owner === senderId ||
        participants.some(p => p.id === senderId && p.admin)

    if (!isAdmin) return sendText(sock, jid, 'khusus admin grup', m)

    let target = null

    if (q?.senderId) {
        target = q.senderId
    } else {
        const mentioned =
            m?.message?.extendedTextMessage?.contextInfo?.mentionedJid
        if (Array.isArray(mentioned) && mentioned.length) target = mentioned[0]
    }

    if (!target) return sendText(sock, jid, 'infokan hama nya', m)

    const member = participants.find(v => v.id === target)
    if (!member) return sendText(sock, jid, 'member tidak ditemukan', m)

    if (metadata.owner === target) {
        return sendText(sock, jid, 'ini raja grupnya sayang gabisa 😭', m)
    }

    await sock.sendMessage(
        jid,
        { text: `sebagaimana yang rajaku inginkan... ${tag(target)}`, mentions: [target] },
        { quoted: m }
    )
    await delay(3000)

    await sock.sendMessage(
        jid,
        { text: 'jika itu perintah maka hamba akan melakukannya!' },
        { quoted: m }
    )
    await delay(3000)

    await sock.groupParticipantsUpdate(jid, [target], 'remove')

    return sock.sendMessage(
        jid,
        { text: `${tag(target)} hamba semakin bertambah kuat...wahai rajaku`, mentions: [target] },
        { quoted: m }
    )
}

handler.pluginName = 'kick'
handler.command = ['kick', 'dor']
handler.category = ['group']
handler.description = 'kick member'
handler.meta = {
    fileName: 'group-kick.js',
    version: '1.6',
    author: 'Kado'
}

export default handler