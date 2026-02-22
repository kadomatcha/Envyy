import { sendText } from '#helper'
import { isJidGroup } from 'baileys'

async function handler({ m, text, jid, sock }) {
    if (!isJidGroup(jid)) {
        return sendText(sock, jid, 'khusus grup', m)
    }

    const metadata = await sock.groupMetadata(jid)
    const senderId = m.senderId

    const isAdmin = metadata.participants.some(p => {
        if (p.id === senderId && p.admin) return true
        if (metadata.owner === senderId) return true
        return false
    })

    if (!isAdmin) {
        return sendText(sock, jid, 'khusus admin grup', m)
    }

    // ===== DB INIT =====
    global.db ??= { data: { chats: {} } }
    global.db.data.chats ??= {}
    global.db.data.chats[jid] ??= {}

    const opt = (text || '').toLowerCase()

    if (opt === 'on') {
        global.db.data.chats[jid].welcome = true
        return sendText(sock, jid, '✅ welcome aktif', m)
    }

    if (opt === 'off') {
        global.db.data.chats[jid].welcome = false
        return sendText(sock, jid, '❌ welcome mati', m)
    }

    return sendText(
        sock,
        jid,
        'pakai:\nwelcome on\nwelcome off',
        m
    )
}

handler.pluginName = 'welcome'
handler.command = ['welcome']
handler.category = ['group']
handler.deskripsi = 'toggle welcome (admin only)'
handler.meta = {
    fileName: 'group-welcome.js',
    version: '1.0',
    author: 'Kado'
}

export default handler