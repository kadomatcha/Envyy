import axios from 'axios'
import dns from 'dns/promises'
import { sendText, textOnlyMessage, botInfo, userManager } from '#helper'

function pickTarget(text = '') {
    const t = String(text).trim()
    if (!t) return null
    const parts = t.split(/\s+/).filter(Boolean)
    return parts[0] || null
}

function isIPv4(input) {
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(input) && input.split('.').every(n => Number(n) >= 0 && Number(n) <= 255)
}

function safe(v, fallback = '-') {
    return v === undefined || v === null || v === '' ? fallback : String(v)
}

async function resolveHost(target) {
    if (isIPv4(target)) return { ip: target, host: target }
    const clean = target.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    const res = await dns.lookup(clean)
    return { ip: res.address, host: clean }
}

async function handler({ sock, m, jid, text, q }) {
if (!userManager.trustedJids.has(m.senderId)) return

    if (!textOnlyMessage(m)) return

    const fromReply =
        q?.text ||
        q?.message?.conversation ||
        q?.message?.extendedTextMessage?.text ||
        ''

    const target = pickTarget(text) || pickTarget(fromReply)
    if (!target) return sendText(sock, jid, 'masukin target nya ya rajaku\ncontoh: ip 20.52.132.48\ncontoh: ip srv.acodex.my.id', m)

    let host = target
    let ip = target

    try {
        const r = await resolveHost(target)
        host = r.host
        ip = r.ip
    } catch {
        return sendText(sock, jid, 'hamba gagal membaca target itu, rajaku', m)
    }

    let data = null
    try {
        const res = await axios.get(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,query,country,countryCode,regionName,region,city,zip,timezone,isp,org,as,lat,lon`, { timeout: 8000 })
        data = res.data || null
    } catch {
        data = null
    }

    if (!data || data.status !== 'success') {
        const msg = safe(data?.message, 'tidak bisa mengambil data')
        return sendText(sock, jid, `hamba gagal melacak, rajaku\nalasan: ${msg}`, m)
    }

    const out =
`
━━━━━━━━━━━━━━━━━━━━━━

Target
> Host : ${safe(host)}
> IP   : ${safe(data.query)}

Location
> Country  : ${safe(data.country)} (${safe(data.countryCode)})
> Region   : ${safe(data.regionName)} (${safe(data.region)})
> City     : ${safe(data.city)}
> ZIP      : ${safe(data.zip)}
> Timezone : ${safe(data.timezone)}

Network
> ISP : ${safe(data.isp)}
> Org : ${safe(data.org)}
> ASN : ${safe(data.as)}

Coordinates
> Latitude  : ${safe(data.lat)}
> Longitude : ${safe(data.lon)}

━━━━━━━━━━━━━━━━━━━━━━
${botInfo?.sdn || 'acodex'}
made by kadokun corporation`

    return sock.sendMessage(jid, { text: `\`\`\`\n${out}\n\`\`\`` }, { quoted: m })
}

handler.pluginName = 'ip track'
handler.command = ['ip']
handler.category = ['info']
handler.description = 'lacak ip'
handler.meta = {
    fileName: 'developer-iptrack.js',
    version: '1.0',
    author: botInfo?.an || 'Kado'
}

export default handler