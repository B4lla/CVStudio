/** Local scheduling, opt-in. The application must be open; no OS service. */
export const backupIntervals=[24,72,168] as const;
export type BackupInterval=typeof backupIntervals[number];
export type BackupSchedule={enabled:boolean;hours:BackupInterval;lastSuccess:number};
export const defaultBackupSchedule:BackupSchedule={enabled:false,hours:24,lastSuccess:0};
export function readBackupSchedule(raw:string|null):BackupSchedule{try{const x=JSON.parse(raw??'null');if(x&&typeof x.enabled==='boolean'&&backupIntervals.includes(x.hours)&&Number.isSafeInteger(x.lastSuccess)&&x.lastSuccess>=0)return {enabled:x.enabled,hours:x.hours,lastSuccess:x.lastSuccess};}catch{/* invalid preferences */}return {...defaultBackupSchedule};}
export function backupDue(schedule:BackupSchedule,now:number):boolean{return schedule.enabled&&Number.isFinite(now)&&now>=0&&(schedule.lastSuccess===0||schedule.lastSuccess>now||now-schedule.lastSuccess>=schedule.hours*3_600_000);}
