import fs from 'node:fs';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json; charset=utf-8'};
const assets=Object.fromEntries(['index.html','style.css','history.css','app.js','engine.js','location.js','history.js','history-model.js'].map(name=>['/'+name,{body:fs.readFileSync('web/'+name,'utf8'),type:types[name.split('.').pop()]}]));
assets['/history.json']={body:fs.readFileSync('data/history.json','utf8'),type:types.json};
const modules=['context','routes','events'].map(name=>fs.readFileSync('worker/'+name+'.js','utf8').replaceAll('export ',''));
const worker=fs.readFileSync('worker/index.js','utf8').replace(/^import .+;\r?\n/gm,'');
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
fs.writeFileSync('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+modules.join('\n')+'\n'+worker);
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');console.log('Worker built with '+Object.keys(assets).length+' assets; secrets are runtime-only.');
