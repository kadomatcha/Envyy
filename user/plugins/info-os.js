import os from 'os'
import axios from 'axios'
import util from 'util'
import { botInfo, textOnlyMessage } from '#helper'

const run = util.promisify((await import('child_process')).exec)

function formatUptime(sec) {
    sec = Number(sec)
    const d = Math.floor(sec / 86400)
    const h = Math.floor((sec % 86400) / 3600)
    const m = Math.floor((sec % 3600) / 60)
    const s = Math.floor(sec % 60)
    return `${d}h ${h}j ${m}m ${s}d`
}

function formatMB(bytes) {
    return (bytes / 1024 / 1024).toFixed(2) + ' MB'
}

async function getDisk() {
    try {
        const { stdout } = await run('df -h / | tail -1')
        const parts = stdout.trim().split(/\s+/)
        return {
            total: parts[1],
            used: parts[2],
            free: parts[3],
            percent: parts[4]
        }
    } catch {
        return null
    }
}

async function getGit() {
    try {
        const { stdout } = await run('git rev-parse --abbrev-ref HEAD')
        return stdout.trim()
    } catch {
        return '-'
    }
}

function buildPollVotes() {
    return Object.entries(process.memoryUsage()).map(v => ({
        optionName: v[0] + ' MB',
        optionVoteCount: Number((v[1] / (1024 * 1024)).toFixed(2))
    }))
}

async function handler({ sock, m, text, jid, q }) {
    if (!textOnlyMessage(m)) return
    if (text) return

    const start = Date.now()

    try {
        const cpu = os.cpus()?.[0] || { model: '-' }
        const totalRam = os.totalmem()
        const freeRam = os.freemem()
        const usedRam = totalRam - freeRam

        const disk = await getDisk()
        const gitBranch = await getGit()

        let net = {}
        try {
            const { data } = await axios.get('http://ip-api.com/json/', { timeout: 8000 })
            net = data || {}
        } catch {}

        const latency = Date.now() - start

        const osText =
`📊 DETAIL RESOURCE SERVER & NETWORK
━━━━━━━━━━━━━━━━━━━━━━━━

🌐 NETWORK & ISP
> ISP: ${net.isp || '-'}
> Org: ${net.org || '-'}
> IP: ${net.query || '-'}
> Location: ${net.city || '-'}, ${net.country || '-'}
> ASN: ${net.as || '-'}

💻 HARDWARE & OS
> Platform: ${os.platform()} (${os.arch()})
> Hostname: ${os.hostname()}
> CPU: ${cpu.model || '-'}
> Core: ${os.cpus().length}
> Load Avg: ${os.loadavg()[0].toFixed(2)}
> Node.js: ${process.version}

🧠 MEMORY
> Total: ${formatMB(totalRam)}
> Used: ${formatMB(usedRam)}
> Free: ${formatMB(freeRam)}
> Bot RSS: ${formatMB(process.memoryUsage().rss)}
> Heap Used: ${formatMB(process.memoryUsage().heapUsed)}

💾 STORAGE
${disk
    ? `> Total: ${disk.total}\n> Used: ${disk.used}\n> Free: ${disk.free}\n> Usage: ${disk.percent}`
    : '> Tidak terdeteksi'
}

⚙️ SERVICE
> Server Uptime: ${formatUptime(os.uptime())}
> Bot Uptime: ${formatUptime(process.uptime())}
> Git Branch: ${gitBranch}
> Speed: ${latency} ms
> Time: ${new Date().toLocaleString('id-ID')}

━━━━━━━━━━━━━━━━━━━━━━━━
${botInfo.sdn || 'acodex'} 🚀`

        const content = {
            pollResultSnapshotMessage: {
                name: `\`\`\`\n${osText}\n\`\`\``,
                pollVotes: buildPollVotes(),
                contextInfo: {
                    forwardingScore: 127,
                    isForwarded: true,
                    forwardedNewsletterMessageInfo: {
                        newsletterJid: '173817930489991@lid',
                        serverMessageId: 0,
                        newsletterName: botInfo.sdn
                    },
                    forwardOrigin: 0
                },
                pollType: 0
            }
        }

        await sock.relayMessage(jid, content, {})
    } catch (e) {
        const content = {
            pollResultSnapshotMessage: {
                name: `\`\`\`error\n${e?.message || e}\n\`\`\``,
                pollVotes: [],
                contextInfo: {
                    forwardingScore: 127,
                    isForwarded: true,
                    forwardedNewsletterMessageInfo: {
                        newsletterJid: '173817930489991@lid',
                        serverMessageId: 0,
                        newsletterName: botInfo.sdn
                    },
                    forwardOrigin: 0
                },
                pollType: 0
            }
        }
        await sock.relayMessage(jid, content, {})
    }
}

handler.pluginName = 'ks'
handler.description = 'abcd'
handler.command = ['os']
handler.category = ['info']
handler.meta = {
    fileName: 'info-os.js',
    version: '1',
    author: botInfo.an
}

export default handler