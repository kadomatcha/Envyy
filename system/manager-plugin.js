import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { botInfo } from './bot-info.js'
import { prefixManager, allPath } from './helper.js'

export default class PluginManager {
    categoryArray = []
    mapCatWithCmdArray = new Map()
    plugins = new Map()
    forMenu = {
        menuText: '',
        menuAllText: '',
        category: new Map()
    }

    buildMenu() {
        console.log('menu build')

        this.forMenu.category.clear()
        this.forMenu.menuAllText = ''
        this.forMenu.menuText = ''
        this.mapCatWithCmdArray.clear()

        const prefix = prefixManager.getInfo()
        const pa = Array.from(this.plugins)

        // map category -> command
        pa.forEach((p, i, plug) => {
            const catArr = p[1].category
            catArr.forEach(cat => {
                if (!this.mapCatWithCmdArray.get(cat))
                    this.mapCatWithCmdArray.set(cat, [])
                this.mapCatWithCmdArray
                    .get(cat)
                    .push({ cmd: p[0], plugin: plug[i] })
            })
        })

        this.categoryArray = Array
            .from(this.mapCatWithCmdArray.keys())
            .sort()

     
        this.forMenu.menuText =
            '```\n' +
            this.categoryArray
                .map(c => `${botInfo.b1f}${c}${botInfo.b1b}`)
                .join('\n') +
            '\n```'

       
        const ar = Array.from(this.mapCatWithCmdArray.entries())
            .map(v => [
                v[0],
                '```\n' +
                `${botInfo.b1f}${v[0]}${botInfo.b1b}\n` +
                v[1]
                    .map(obj => {
                        const p = obj.plugin[1].config?.bypassPrefix
                            ? ''
                            : prefix.isEnable
                                ? prefix.prefixList[0]
                                : ''
                        return `${botInfo.b2f}${p}${obj.cmd} (${obj.plugin[1].pluginName})${botInfo.b2b}`
                    })
                    .sort()
                    .join('\n') +
                '\n```'
            ])

        ar.forEach(v => this.forMenu.category.set(v[0], v[1]))

      
        
        this.forMenu.menuAllText =
            ar.map(v => v[1]).join('\n\n')
    }

    async loadPlugins() {
        console.log('load plugin')
        this.plugins.clear()

        const allPluginPath = [
            path.join(allPath.systemPlugins),
            path.join(allPath.userPlugins),
        ]

        for (let i = 0; i < allPluginPath.length; i++) {
            await this.processAllPluginsFromDir(allPluginPath[i])
        }
    }

    async processAllPluginsFromDir(folderPath) {
        let files = []
        try {
            files = await fs.promises.readdir(folderPath)
        } catch {
            console.error(`❌ gagal membaca folder\n${folderPath}`)
            return
        }

        files = files.filter(f => f.endsWith('.js'))

        for (let i = 0; i < files.length; i++) {
            const filePath = path.join(folderPath, files[i])
            const fileUrl = pathToFileURL(filePath).href + `?t=${Date.now()}`

            try {
                const module = await import(fileUrl)
                const inspect = this.verifyModule(module)
                if (!inspect.ok) throw Error(inspect.reason)

                const handler = module.default
                const command = handler.command

                for (let i = 0; i < command.length; i++) {
                    const same = this.plugins.get(command[i])
                    if (same)
                        throw Error(
                            `command ${command[i]} sudah dipakai ${same.pluginName}`
                        )
                }

                handler.dir = fileURLToPath(fileUrl)

                command.forEach(cmd => {
                    this.plugins.set(cmd, handler)
                })

                console.log(`[ OK ] ${removeBust(filePath)}`)
            } catch (e) {
                console.error(
                    `[FAIL] ${removeBust(filePath)}\n${e.stack}\n`
                )
            }
        }
    }

    verifyModule(module) {
        const error = reason => ({ ok: false, reason })
        const success = reason => ({ ok: true, reason })
        const arrayNotEmpty = arr => Array.isArray(arr) && arr.length
        const singleWord = str => /^[^\s]+$/.test(str)
        const stringNotEmpty = str =>
            typeof str === 'string' &&
            str.length &&
            !str.startsWith(' ') &&
            !str.endsWith(' ')

        if (typeof module?.default !== 'function')
            return error('export default harus function')

        const { pluginName, command, category, meta } = module.default

        if (!stringNotEmpty(pluginName))
            return error('pluginName invalid')

        if (!arrayNotEmpty(command))
            return error('command harus array dan tidak kosong')

        for (let i = 0; i < command.length; i++) {
            if (!singleWord(command[i]))
                return error(`command invalid: ${command[i]}`)
        }

        if (!arrayNotEmpty(category))
            return error('category invalid')

        if (!/^[a-zA-Z0-9-]+\.js$/.test(meta?.fileName))
            return error('meta.fileName invalid')

        return success('ok')
    }
}

const removeBust = s => s.split('?')[0]