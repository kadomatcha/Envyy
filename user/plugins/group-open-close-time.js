import { sendText } from '#helper'
import { isJidGroup } from 'baileys'

const groupTimers = new Map()

function parseTime(input = '') {
    const match = input.match(/(\d+)\s*(detik|menit|jam|hari)/i)
    if (!match) return null

    const value = Number(match[1])
    const unit = match[2].toLowerCase()

    const map = {
        detik: 1000,
        menit: 60 * 1000,
        jam: 60 * 60 * 1000,
        hari: 24 * 60 * 60 * 1000
    }

    return value * map[unit]
}

function pick(list) {
    return list[Math.floor(Math.random() * list.length)]
}

function noTimer() {
    return pick([
        'hamba tidak menemukan perintah waktu yang sedang berjalan, rajaku',
        'belum ada titah waktu yang aktif, rajaku',
        'hamba menunggu perintah baru, belum ada timer berjalan'
    ])
}

function canceled() {
    return pick([
        'baik rajaku, titah waktu hamba batalkan',
        'perintah dihentikan, hamba kembali menunggu',
        'titah dibatalkan, hamba patuh'
    ])
}

function wrongFormat(cmd) {
    return pick([
        `titah kurang jelas, rajaku\ncontoh:\n${cmd} 10 menit\n${cmd} -c`,
        `hamba belum memahami perintah itu, rajaku\ncontoh:\n${cmd} 10 menit\n${cmd} -c`,
        `perintah tidak lengkap, rajaku\ncontoh:\n${cmd} 10 menit\n${cmd} -c`
    ])
}

function closeText(text) {
    return pick([
        `titah diterima, rajaku\nhamba menutup grup untuk sementara\nakan dibuka dalam ${text}`,
        `atas perintah rajaku\nhamba mengamankan grup sejenak\nakan dibuka dalam ${text}`,
        `baik rajaku\nhamba menahan akses grup sementara\nakan dibuka dalam ${text}`
    ])
}

function openText(text) {
    return pick([
        `titah diterima, rajaku\nhamba membuka grup untuk sementara\nakan ditutup dalam ${text}`,
        `atas perintah rajaku\nhamba membuka akses grup sejenak\nakan ditutup dalam ${text}`,
        `baik rajaku\nhamba membuka grup sementara\nakan ditutup dalam ${text}`
    ])
}

function openedDone() {
    return pick([
        'waktu telah tiba, rajaku\nhamba membuka kembali grup',
        'titah selesai, rajaku\ngrup kini terbuka',
        'perintah tuntas, rajaku\nakses grup telah dibuka'
    ])
}

function closedDone() {
    return pick([
        'waktu telah tiba, rajaku\nhamba menutup kembali grup',
        'titah selesai, rajaku\ngrup kini tertutup',
        'perintah tuntas, rajaku\nakses grup telah dihentikan'
    ])
}

async function handler({ m, jid, sock, command, text }) {
    if (!isJidGroup(jid)) return sendText(sock, jid, 'perintah ini hanya berlaku di grup', m)

    const metadata = await sock.groupMetadata(jid)
    const senderId = m.senderId
    const participants = metadata?.participants || []

    const isAdmin =
        metadata?.owner === senderId ||
        participants.some(p => p.id === senderId && p.admin)

    if (!isAdmin) return sendText(sock, jid, 'hanya rajaku yang dapat memberi titah', m)

    if (text?.includes('-c')) {
        const timer = groupTimers.get(jid)
        if (!timer) return sendText(sock, jid, noTimer(), m)
        clearTimeout(timer)
        groupTimers.delete(jid)
        return sendText(sock, jid, canceled(), m)
    }

    const duration = parseTime(text)
    if (!duration) return sendText(sock, jid, wrongFormat(command), m)

    if (groupTimers.has(jid)) {
        clearTimeout(groupTimers.get(jid))
        groupTimers.delete(jid)
    }

    if (command === 'opentime') {
        await sock.groupSettingUpdate(jid, 'announcement')
        await sendText(sock, jid, closeText(text), m)

        const timer = setTimeout(async () => {
            await sock.groupSettingUpdate(jid, 'not_announcement')
            await sendText(sock, jid, openedDone(), m)
            groupTimers.delete(jid)
        }, duration)

        groupTimers.set(jid, timer)
        return
    }

    if (command === 'closetime') {
        await sock.groupSettingUpdate(jid, 'not_announcement')
        await sendText(sock, jid, openText(text), m)

        const timer = setTimeout(async () => {
            await sock.groupSettingUpdate(jid, 'announcement')
            await sendText(sock, jid, closedDone(), m)
            groupTimers.delete(jid)
        }, duration)

        groupTimers.set(jid, timer)
        return
    }
}

handler.pluginName = 'open/close time'
handler.command = ['opentime', 'closetime']
handler.category = ['group']
handler.description = 'acodex menjalankan titah rajaku'
handler.meta = {
    fileName: 'group-open-close-time.js',
    version: '1.6',
    author: 'Kado'
}

export default handler