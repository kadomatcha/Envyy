import { generateWAMessageFromContent, proto } from 'baileys'
import fetch from 'node-fetch'
import { sendText, userManager } from '#helper'

const PANEL_CONFIG = {
    domain: 'https://srv.acodex.my.id', //domain pake https
    appKey: 'ptla_kipGdyGaj2tPjOdcr1bzXB0hgZ5l7daidNNVIaNCxPX', //plta
    clientKey: 'ptlc_OzqBsfhiCccE13Ds48MbbqdqPNnQ2281lI9SDQDxXWT' //pltc
}

function formatError(err) {
    const msg = err.message || ''
    if (msg.includes('404')) return 'Server not found. Ensure the ID is correct.'
    if (msg.includes('403')) return 'Access denied. Check API Key permissions.'
    if (msg.includes('401')) return 'Unauthorized. Invalid or expired API Key.'
    if (msg.includes('412')) return 'Server is processing or suspended.'
    if (msg.includes('500')) return 'Internal Panel Error.'
    if (msg.includes('ECONNREFUSED')) return 'Panel inaccessible (Down).'
    return `Error: ${msg}`
}

function formatSize(bytes) {
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
}

async function pteroFetch(type, endpoint, method = 'GET', body = null) {
    const url = `${PANEL_CONFIG.domain}/api/${type}/${endpoint}`
    const token = type === 'application' ? PANEL_CONFIG.appKey : PANEL_CONFIG.clientKey
    
    if (!token || token.includes('YOUR_CLIENT_KEY')) {
        throw new Error(`API Key for type '${type}' is not configured.`)
    }

    const headers = {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': `Application/vnd.pterodactyl.v1+json`
    }

    const options = { method, headers }
    if (body) options.body = JSON.stringify(body)

    try {
        const res = await fetch(url, options)
        
        if (res.status === 204) return null

        const text = await res.text()

        if (!res.ok) {
            try {
                const json = JSON.parse(text)
                const errDetail = json.errors?.[0]?.detail || json.errors?.[0]?.code || 'Unknown Error'
                throw new Error(`${res.status} ${errDetail}`)
            } catch (e) {
                throw new Error(`HTTP ${res.status}: ${text.substring(0, 50)}`)
            }
        }
        return text ? JSON.parse(text) : null
    } catch (e) {
        throw e
    }
}

async function getServerWithAllocations(id) {
    const data = await pteroFetch('application', `servers/${id}?include=allocations`)
    return data
}

async function getUserById(id) {
    const data = await pteroFetch('application', `users/${id}`)
    return data.attributes
}

async function updateUserPassword(userId, userData, newPassword) {
    const body = {
        username: userData.username,
        email: userData.email,
        first_name: userData.first_name,
        last_name: userData.last_name,
        password: newPassword,
        language: userData.language || 'en'
    }
    await pteroFetch('application', `users/${userId}`, 'PATCH', body)
}

async function getResources(uuid) {
    try {
        const data = await pteroFetch('client', `servers/${uuid}/resources`)
        const attr = data.attributes
        return {
            state: attr.current_state || 'unknown',
            memory_bytes: attr.resources?.memory_bytes || 0,
            cpu_absolute: attr.resources?.cpu_absolute || 0,
            disk_bytes: attr.resources?.disk_bytes || 0
        }
    } catch (e) {
        return { state: 'offline', memory_bytes: 0, cpu_absolute: 0, disk_bytes: 0 }
    }
}

async function setPower(uuid, signal) {
    await pteroFetch('client', `servers/${uuid}/power`, 'POST', { signal })
}

async function handler({ sock, m, text, jid }) {
if (!userManager.trustedJids.has(m.senderId)) return
    const reply = (msg) => sendText(sock, jid, msg, m)
    const mikasa = sock || global.sock
    
    const args = text?.trim().split(/\s+/) || []
    
    let progressKey = null
    const update = async (msg) => {
        if (mikasa) {
            if (!progressKey) {
                const sent = await mikasa.sendMessage(jid, { text: msg }, { quoted: m })
                progressKey = sent.key
            } else {
                await mikasa.sendMessage(jid, { text: msg, edit: progressKey })
            }
        }
    }

    try {
        const action = (args[0] || '').toLowerCase()
        const targetId = args[1]
        const param3 = args[2]

        const validActions = ['list', 'detail', 'start', 'stop', 'restart', 'delete', 'resetpwd']

        if (!validActions.includes(action)) {
            let menu = `PANEL MANAGER MENU\n\n` +
                        `Command List:\n` +
                        `• panel list\n` +
                        `• panel detail <id>\n` +
                        `• panel start <id>\n` +
                        `• panel stop <id>\n` +
                        `• panel restart <id>\n` +
                        `• panel resetpwd <id> <pass>\n` +
                        `• panel delete <id>`
            return reply(menu)
        }

        if (action === 'list') {
            await reply('Fetching server data...')
            try {
                const res = await pteroFetch('application', 'servers?per_page=50')
                const servers = res.data
                
                if (!servers.length) return reply('No servers found.')

                servers.sort((a, b) => a.attributes.id - b.attributes.id)

                const txt = servers.map(s => {
                    const attr = s.attributes
                    return `------------------\nID: ${attr.id}\nName: ${attr.name}\nNode: ${attr.node}\nRam: ${attr.limits.memory === 0 ? 'Unlimited' : (attr.limits.memory / 1024).toFixed(1) + ' GB'}`
                }).join('\n')

                return reply(`SERVER PANEL LIST\nTotal: ${res.meta.pagination.total}\n\n${txt}`)
            } catch (e) {
                return reply(formatError(e))
            }
        }

        if (!targetId) return reply(`Please enter Server ID.\nExample: panel ${action} 15`)

        let fullServerData, serverAttr, serverUUID
        try {
            fullServerData = await getServerWithAllocations(targetId)
            serverAttr = fullServerData.attributes
            serverUUID = serverAttr.identifier
        } catch (e) {
            return reply(formatError(e))
        }

        if (action === 'detail') {
            await update(`Checking Server ${targetId}...`)
            try {
                let statusTxt = 'OFFLINE'
                let ramUsed = '0.00 GB'
                let diskUsed = '0.00 GB'
                let cpuUsed = '0'
                
                if (PANEL_CONFIG.clientKey && !PANEL_CONFIG.clientKey.includes('YOUR_')) {
                    const stats = await getResources(serverUUID)
                    statusTxt = stats.state.toUpperCase()
                    ramUsed = formatSize(stats.memory_bytes)
                    diskUsed = formatSize(stats.disk_bytes)
                    cpuUsed = stats.cpu_absolute.toFixed(2)
                }

                const allocations = serverAttr.relationships?.allocations?.data || []
                
                let defaultAlloc = allocations.find(a => a.attributes.is_default)
                if (!defaultAlloc && allocations.length > 0) defaultAlloc = allocations[0]
                
                const ip = defaultAlloc?.attributes?.ip_alias || defaultAlloc?.attributes?.ip || 'Unknown'
                const port = defaultAlloc?.attributes?.port || 'Unknown'
                const fullAddress = (ip !== 'Unknown' && port !== 'Unknown') ? `${ip}:${port}` : 'Unknown'

                const ramLimit = serverAttr.limits.memory === 0 ? 'Unlimited' : `${(serverAttr.limits.memory / 1024).toFixed(1)} GB`
                const diskLimit = serverAttr.limits.disk === 0 ? 'Unlimited' : `${(serverAttr.limits.disk / 1024).toFixed(1)} GB`

                await update(
                    `SERVER DETAIL ${targetId}\n\n` +
                    `Name: ${serverAttr.name}\n` +
                    `Status: ${statusTxt}\n` +
                    `Node: ${serverAttr.node}\n` +
                    `IP: ${fullAddress}\n\n` +
                    `CPU: ${cpuUsed}%\n` +
                    `RAM: ${ramUsed} / ${ramLimit}\n` +
                    `Disk: ${diskUsed} / ${diskLimit}\n` +
                    `Owner ID: ${serverAttr.user}`
                )
            } catch (e) { 
                await update(formatError(e)) 
            }
            return
        }

        if (action === 'delete') {
            const ownerId = serverAttr.user
            await update(`Deleting Server ${targetId}...`)
            try {
                await pteroFetch('application', `servers/${targetId}`, 'DELETE')
                
                await update(`Server deleted. Deleting User ID ${ownerId}...`)
                await pteroFetch('application', `users/${ownerId}`, 'DELETE')

                await update(`Success! Server ${targetId} and User ID ${ownerId} have been permanently deleted.`)
            } catch (e) { 
                await update(formatError(e)) 
            }
            return
        }

        if (action === 'resetpwd') {
            if (!param3) return reply(`Please enter new password.\nFormat: panel resetpwd ${targetId} <password>`)
            
            await update(`Fetching server owner data ${targetId}...`)
            try {
                const ownerId = serverAttr.user
                const userData = await getUserById(ownerId)
                
                await update(`Changing password for user ${userData.username}...`)
                await updateUserPassword(ownerId, userData, param3)
                
                await update(`Success! Panel account password for server ${targetId} (${serverAttr.name}) has been changed.\n\nUsername: ${userData.username}\nNew Pass: ${param3}`)
            } catch (e) {
                await update(formatError(e))
            }
            return
        }

        try {
            if (action === 'start') {
                await update(`Starting Server ${targetId}...`)
                await setPower(serverUUID, 'start')
                await update(`Server ${targetId} started successfully.`)
            }
            else if (action === 'stop') {
                await update(`Stopping Server ${targetId}...`)
                await setPower(serverUUID, 'stop')
                await update(`Server ${targetId} stopped successfully.`)
            }
            else if (action === 'restart') {
                await update(`Restarting Server ${targetId}...`)
                await setPower(serverUUID, 'restart')
                await update(`Server ${targetId} restarted successfully.`)
            }
        } catch (e) {
            const err = formatError(e)
            if (err.includes('API Key')) {
                await update(`Failed: Power feature requires Client API Key in configuration.`)
            } else {
                await update(err)
            }
        }

    } catch (err) {
        console.error(err)
        reply(`System Error: ${err.message}`)
    }
}

handler.pluginName = 'Pterodactyl Manager'
handler.command = ['panel']
handler.meta = {
fileName: 'panel-manager.js'
}
handler.category = ['panel']
handler.description = `A comprehensive tool for managing Pterodactyl servers. It supports listing servers, viewing details, and performing power actions like start, stop, or restart. To use, type the command followed by the action and server ID (e.g., panel start 1).`

export default handler