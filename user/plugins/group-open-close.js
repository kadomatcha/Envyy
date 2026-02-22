import { sendText } from '#helper'
import { isJidGroup } from 'baileys'

async function handler({ m, jid, sock, command }) {
    if (!isJidGroup(jid)) return sendText(sock, jid, 'perintah ini hanya berlaku di grup', m)

    const metadata = await sock.groupMetadata(jid)
    const senderId = m.senderId
    const participants = metadata?.participants || []

    const isAdmin =
        metadata?.owner === senderId ||
        participants.some(p => p.id === senderId && p.admin)

    if (!isAdmin) return sendText(sock, jid, 'hanya rajaku yang dapat memberi titah', m)

    if (command === 'open') {
        await sock.groupSettingUpdate(jid, 'not_announcement')
        return sendText(sock, jid, 'titah diterima, rajaku\ngrup telah hamba buka, silakan berbicara', m)
    }

    if (command === 'close') {
        await sock.groupSettingUpdate(jid, 'announcement')
        return sendText(sock, jid, 'titah diterima, rajaku\ngrup telah hamba tutup, hanya rajaku yang bisa berbicara', m)
    }

    return sendText(sock, jid, 'hamba tidak mengenal titah itu, rajaku', m)
}

handler.pluginName = 'open/close'
handler.command = ['open', 'close']
handler.category = ['group']
handler.description = 'acodex menjalankan titah rajaku'
handler.meta = {
    fileName: 'group-open-close.js',
    version: '1.2',
    author: 'Kado'
}

export default handler