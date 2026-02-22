import { generateWAMessageFromContent } from 'baileys'
import fetch from 'node-fetch'
import { sendText, botInfo, userManager } from '#helper'

const PANEL_CONFIG = {
    domain: 'https://srv.acodex.my.id', //domain pake https
    apikey: 'ptla_kipGdyGaj2tPjOdcr1bzXB0hgZ5l7daidNNVIaNCxPX', // ptla
    eggId: 15, //egg id
    nestId: 5, //nest id
    locationIds: [1], //location id
    defaultNode: 1
}

const DOCKER_IMAGE = 'ghcr.io/parkervcp/yolks:nodejs_18'

const generatePassword = (length = 10) => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

const cleanUsername = (name) => {
    if (!name) return 'user' + Math.floor(Math.random() * 1000)
    return name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 10) || 'user' + Math.floor(Math.random() * 1000)
}

const formatError = (err) => {
    const msg = err.message || ''
    if (msg.includes('The username has already been taken')) return 'Username already taken.'
    if (msg.includes('The email has already been taken')) return 'Email already registered.'
    return `API Error: ${msg}`
}

async function pteroFetch(endpoint, method = 'GET', body = null) {
    const url = `${PANEL_CONFIG.domain}/api/application/${endpoint}`
    const options = {
        method,
        headers: {
            'Authorization': `Bearer ${PANEL_CONFIG.apikey}`,
            'Content-Type': 'application/json',
            'Accept': 'Application/vnd.pterodactyl.v1+json'
        }
    }
    if (body) options.body = JSON.stringify(body)

    const res = await fetch(url, options)
    const text = await res.text()
    
    if (!res.ok) {
        try {
            const jsonErr = JSON.parse(text)
            throw new Error(jsonErr.errors?.map(e => e.detail || e.code).join(', ') || 'Unknown Error')
        } catch (parseErr) {
            throw new Error(text.includes('nginx') ? `Server Error (${res.status})` : text)
        }
    }
    return JSON.parse(text)
}

async function createUser(username, email, password) {
    const data = await pteroFetch('users', 'POST', {
        username, email, password, first_name: username, last_name: "User", language: "en"
    })
    return data.attributes
}

async function createServer(userId, serverName) {
    const startupCmd = `/bin/bash` //start up cmd disesuaikan sama egg
    
    const data = await pteroFetch('servers', 'POST', {
        name: serverName,
        user: userId,
        egg: PANEL_CONFIG.eggId,
        docker_image: DOCKER_IMAGE,
        startup: startupCmd,
        environment: { 
            "CMD_RUN": "npm start", 
            "AUTO_UPDATE": "0", 
            "NODE_PACKAGES": "", 
            "UNNODE_PACKAGES": "", 
            "CUSTOM_ENVIRONMENT_VARIABLES": "",
            "ENABLE_CF_TUNNEL": "false",
            "USER_UPLOAD": "false" // ini additional lainnya yang ga harus disamain
        },
        limits: { memory: 0, swap: 0, disk: 0, io: 500, cpu: 0 },
        feature_limits: { databases: 1, backups: 0, allocations: 0 },
        deploy: { locations: PANEL_CONFIG.locationIds, dedicated_ip: false, port_range: [] }
    })
    return data.attributes
}

async function handler({ sock, m, text, jid }) { 
if (!userManager.trustedJids.has(m.senderId)) return
    const target = m.q || m
    const reply = (msg) => sendText(sock, jid, msg, target)
    const socket = sock || global.sock 
    
    let args = text?.trim().split(/\s+/) || []
    let usernameRaw = null
    let gb = null

    // ambil angka terakhir kalau ada
    if (args.length >= 1) {
        const lastArg = args[args.length - 1]
        if (!isNaN(lastArg)) {
            gb = parseInt(lastArg)
            args.pop()
        }
    }

    // validasi GB
    if (gb !== null) {
        if (gb < 1 || gb > 10) {
            return reply("GB hanya bisa 1 - 10")
        }
    }

    usernameRaw = args.join(" ")

    if (!usernameRaw && m.q) {
        usernameRaw = m.q.pushName || m.q.notify || 'user'
    }

    if (!usernameRaw) {
        return reply(`\`\`\`
How to use:
cpanel <username> <1-10>

Example:
cpanel Acodex 5
Reply user:
cpanel 10
\`\`\``)
    }

    const username = cleanUsername(usernameRaw)
    if (username.length < 3) return reply('Username too short.')

    let progressKey = null

    try {
        if (socket) {
            const loadingMsg = await socket.sendMessage(jid, { 
                text: `Processing panel for: ${username}...` 
            }, { quoted: target })
            progressKey = loadingMsg.key
        }

        const password = generatePassword(8)
        const email = `${username}@acodex.my.id`
        const userData = await createUser(username, email, password)

        const ramMB = gb ? gb * 1024 : 0
        const diskMB = gb ? gb * 1024 : 0

        const serverData = await pteroFetch('servers', 'POST', {
            name: `${username} server`,
            user: userData.id,
            egg: PANEL_CONFIG.eggId,
            docker_image: DOCKER_IMAGE,
            startup: `/bin/bash`,
            environment: { 
                "CMD_RUN": "npm start", 
                "AUTO_UPDATE": "0", 
                "NODE_PACKAGES": "", 
                "UNNODE_PACKAGES": "", 
                "CUSTOM_ENVIRONMENT_VARIABLES": "",
                "ENABLE_CF_TUNNEL": "false",
                "USER_UPLOAD": "false"
            },
            limits: { 
                memory: ramMB, 
                swap: 0, 
                disk: diskMB, 
                io: 500, 
                cpu: 0 
            },
            feature_limits: { databases: 1, backups: 0, allocations: 0 },
            deploy: { locations: PANEL_CONFIG.locationIds, dedicated_ip: false, port_range: [] }
        })

        const finalText = `\`\`\`
USER DETAILS
${'ID'.padEnd(12)} : ${userData.id}
${'Username'.padEnd(12)} : ${username}
${'Email'.padEnd(12)} : ${email}
${'Password'.padEnd(12)} : ${password}
${'Login URL'.padEnd(12)} : ${PANEL_CONFIG.domain}

SERVER DETAILS
${'Name'.padEnd(12)} : ${serverData.attributes.name}
${'RAM'.padEnd(12)} : ${gb ? gb + " GB" : "UNLIMITED"}
${'Disk'.padEnd(12)} : ${gb ? gb + " GB" : "UNLIMITED"}
${'Node Ver'.padEnd(12)} : NodeJS 18

Server is being installed by system.
Please login to check status.
\`\`\``

        if (socket && progressKey) {
            try { await socket.sendMessage(jid, { delete: progressKey }) } catch {}
        }

        if (socket) {
            const buttons = [
                {
                    name: 'cta_copy',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'Copy Username',
                        id: 'copy_user',
                        copy_code: username
                    })
                },
                {
                    name: 'cta_copy',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'Copy Password',
                        id: 'copy_pass',
                        copy_code: password
                    })
                },
                {
                    name: 'cta_url',
                    buttonParamsJson: JSON.stringify({
                        display_text: 'Login Panel',
                        url: PANEL_CONFIG.domain,
                        merchant_url: PANEL_CONFIG.domain
                    })
                }
            ]

            const msgContent = generateWAMessageFromContent(jid, {
                viewOnceMessage: {
                    message: {
                        interactiveMessage: {
                            header: { 
                                title: botInfo.sdn, 
                                hasMediaAttachment: false 
                            },
                            body: { text: finalText },
                            footer: { text: "Use buttons below to copy credentials" },
                            nativeFlowMessage: { buttons }
                        }
                    }
                }
            }, { quoted: target })

            await socket.relayMessage(jid, msgContent.message, {
                messageId: msgContent.key.id,
                additionalNodes: [{
                    tag: "biz",
                    attrs: {},
                    content: [{
                        tag: "interactive",
                        attrs: { type: "native_flow", v: "1" },
                        content: [{
                            tag: "native_flow",
                            attrs: { v: "9", name: "mixed" }
                        }]
                    }]
                }]
            })
        } else {
            await reply(finalText)
        }

    } catch (e) {
        const errMsg = `Failed to Create Panel\n\nReason: ${formatError(e)}`
        if (socket && progressKey) {
            try { await socket.sendMessage(jid, { text: errMsg, edit: progressKey }) } 
            catch { await reply(errMsg) }
        } else {
            await reply(errMsg)
        }
    }
}

handler.pluginName = 'Create Panel Pterodactyl'
handler.command = ['cpanel']
handler.meta = {
fileName: 'panel-create.js'
}
handler.category = ['panel']
handler.description = `Automates the creation of a new user account and server on a Pterodactyl panel. It generates credentials and server details, providing a "Panel Ready" message with login information. To use, type the command followed by a username.`

export default handler