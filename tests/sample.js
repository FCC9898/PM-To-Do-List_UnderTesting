import {burn} from '@kenjiuno/msgreader/lib/Burner.js'
export const table=`待辦如下
| Project | Action Item | Owner | Deadline | Priority | Status | Next Step |
|---|---|---|---|---|---|---|
| A | Test BMC | Kevin | 2099-02-05 | High | Waiting | Check logs |
| B | 確認 BIOS | TBD | TBD | Medium | Open | 分析 |
| C | Old | Tom | TBD | Low | Done | TBD |`
export const meeting='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:slot\r\nSUMMARY:驗證會議\r\nDTSTART;TZID=Asia/Taipei:20990101T103000\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSTATUS:CANCELLED\r\nSUMMARY:Closed\r\nDTSTART:20990101T000000Z\r\nEND:VEVENT\r\nEND:VCALENDAR'
export const mail='From: Alex <alex@example.com>\r\nSubject: Plan A\r\nMessage-ID: <example@work>\r\n\r\nPRIVATE'
export function sampleMsg(){
 const subject=Uint8Array.from(Buffer.from('追蹤問題','utf16le'))
 return burn([{name:'Root Entry',type:5,length:0,children:[1]},{name:'__substg1.0_0037001F',type:2,length:subject.length,binaryProvider:()=>subject}])
}
