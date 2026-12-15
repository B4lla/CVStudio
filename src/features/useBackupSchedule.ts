import {useEffect,useRef,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {backupDue,readBackupSchedule} from '../core/backup-schedule';
import type {BackupSchedule} from '../core/backup-schedule';
const key='cvstudio.backup.schedule.v1';
export function useBackupSchedule(native:boolean,busy:()=>boolean,notify:()=>void){
 const [schedule,setSchedule]=useState(()=>readBackupSchedule(localStorage.getItem(key)));
 const [status,setStatus]=useState('');const [running,setRunning]=useState(false);
 const current=useRef(schedule);current.current=schedule;const busyRef=useRef(busy);busyRef.current=busy;const notifyRef=useRef(notify);notifyRef.current=notify;
 const active=useRef(false);const retryAfter=useRef(0);
 const update=(next:BackupSchedule)=>{current.current=next;setSchedule(next);localStorage.setItem(key,JSON.stringify(next));};
 useEffect(()=>{if(!native)return;let disposed=false;const tick=async()=>{const now=Date.now();if(disposed||active.current||busyRef.current()||now<retryAfter.current||!backupDue(current.current,now))return;active.current=true;setRunning(true);try{await invoke<string>('scheduled_backup');if(disposed)return;update({...current.current,lastSuccess:Date.now()});setStatus('Última copia automática completada.');notifyRef.current();}catch(e){if(!disposed){retryAfter.current=Date.now()+5*60_000;setStatus(`No se pudo crear la copia automática: ${String(e)}. Se reintentará en cinco minutos.`);}}finally{active.current=false;if(!disposed)setRunning(false);}};const timer=window.setInterval(()=>void tick(),60_000);void tick();return()=>{disposed=true;clearInterval(timer);};},[native]);
 return {schedule,update,status,running};
}
