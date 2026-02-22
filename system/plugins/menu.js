import {
    pluginManager,
    sendText,
    sendFancyText,
    tag,
    pickRandom,
    botInfo,
    textOnlyMessage
} from '../helper.js'

async function handler({ sock, m, q, text, jid, command, prefix }) {
    if (!textOnlyMessage(m)) return
    if (q) return

    const pc = `${prefix || ''}${command}`

    // =========================
    // MAIN MENU
    // =========================
    if (!text) {
        const content = pluginManager.forMenu.menuText
        const sampleCommand =
            `${pc} ${pickRandom(pluginManager.categoryArray)}`

        const print =
`halo ${tag(m.senderId)} 👋

ini adalah daftar menu yang tersedia.
silakan pilih kategori yang ingin kamu buka.

${content}

ketik *${sampleCommand}* untuk membuka menu kategori.`

        return await sendFancyText(sock, jid, {
            text: print,
            title: botInfo.dn,
            body: botInfo.st,
            thumbnailUrlOrBuffer: botInfo.tm
        })
    }

    // =========================
    // MENU ALL
    // =========================
    if (text === 'all') {
        const content = pluginManager.forMenu.menuAllText

        const sampleCommand = pickRandom(
            pluginManager.mapCatWithCmdArray.get(
                pickRandom(pluginManager.categoryArray)
            )
        ).cmd

        const _prefix =
            pluginManager.plugins.get(sampleCommand)
                .config?.bypassPrefix
                ? ''
                : prefix || ''

        const example = `${_prefix}${sampleCommand}`

        return await sendFancyText(sock, jid, {
            text:
`${content}

gunakan parameter *-h* untuk melihat detail perintah.
contoh: *${example} -h*`,
            title: botInfo.dn,
            body: botInfo.st,
            renderLargerThumbnail: false,
            thumbnailUrlOrBuffer: botInfo.tm
        })
    }

    // =========================
    // CATEGORY MENU
    // =========================
    const validCategory =
        pluginManager.forMenu.category.get(text)

    if (!validCategory) {
        return sendText(
            sock,
            jid,
            `maaf ${tag(m.senderId)}, kategori *${text}* tidak ditemukan.`
        )
    }

    const sampleCommand = pickRandom(
        pluginManager.mapCatWithCmdArray.get(text)
    ).cmd

    const _prefix =
        pluginManager.plugins.get(sampleCommand)
            .config?.bypassPrefix
            ? ''
            : prefix || ''

    const example = `${_prefix}${sampleCommand}`

    const print =
`${validCategory}

gunakan *-h* untuk melihat fungsi perintah.
contoh: *${example} -h*`

    return await sendFancyText(sock, jid, {
        text: print,
        title: botInfo.sdn,
        body: botInfo.sst,
        renderLargerThumbnail: false,
        thumbnailUrlOrBuffer: botInfo.stm
    })
}

handler.pluginName = 'menu'

handler.description =
    'menampilkan daftar menu dan kategori.\n' +
    'menu\n' +
    'menu <kategori>\n' +
    'menu all'

handler.command = ['menu']
handler.category = ['main']

handler.config = {
    systemPlugin: true
}

handler.meta = {
    fileName: 'menu.js',
    version: '2',
    author: botInfo.an,
    note: 'menu wrapped with codeblock'
}

export default handler