import { pluginManager, userManager, botInfo, editText } from '#helper'

const delay = ms => new Promise(resolve => resolve(setTimeout(resolve, ms)))

async function handler({ sock, m, jid }) {
    if (!userManager.trustedJids.has(m.senderId)) return

    const sent = await sock.sendMessage(jid, { text: 'Initializing reload process...' }, { quoted: m })

    try {
        // Step 1
        await delay(1500)
        await editText(sock, jid, sent, 
`Reload process started.
Loading plugin manager...`)

        // Step 2: Load plugins
        await delay(1500)
        await pluginManager.loadPlugins()

        await editText(sock, jid, sent, 
`Plugins loaded.
Rebuilding menu...`)

        // Step 3: Build menu
        await delay(1500)
        pluginManager.buildMenu()

        // Step 4: Final result
        await delay(1500)
        await editText(sock, jid, sent, 
`Reload completed successfully.

Details:
- Plugins reloaded
- Menu rebuilt
- No repository sync executed`)
        
    } catch (e) {
        await editText(sock, jid, sent, 'Error:\n' + e.message)
    }
}

handler.pluginName = 'reload'
handler.description = 'Reload plugins with detailed progress'
handler.command = ['r']
handler.category = ['developer']
handler.meta = {
    fileName: 'developer-reload.js',
    version: '1.3',
    author: botInfo.an
}

export default handler