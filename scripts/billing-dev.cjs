const {spawn}=require('node:child_process');
const path=require('node:path');
const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','-p','3000'],{stdio:'inherit',windowsHide:true,env:{...process.env,GRIDSTOCK_STORAGE_MODE:'local',GRIDSTOCK_DB:path.resolve('data/billing-sandbox/gridstock.db'),GRIDSTOCK_INITIAL_MODE:'empty'}});
child.on('exit',code=>process.exitCode=code || 0);
process.on('SIGINT',()=>child.kill());
