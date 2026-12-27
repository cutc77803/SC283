import fs from 'node:fs'
import {cmd} from 'web-ext'

const {version}=JSON.parse(fs.readFileSync('SC283/manifest.json','utf8'))
const source='dist/Firefox-v'+version
if(!fs.existsSync(source+'/manifest.json'))throw Error('Run npm run build before lint:ff')
await cmd.lint({sourceDir:source,warningsAsErrors:true,output:'text'})
