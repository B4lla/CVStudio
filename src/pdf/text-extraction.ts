/** Join adjacent PDF spans without inserting fictitious spaces between font fallback runs. */
export type PositionedText={text:string;x:number;y:number;width:number;height:number;hasEOL?:boolean};
function joinRow(items:PositionedText[]){let text='',previous:PositionedText|undefined;for(const item of items){if(previous&&item.x-(previous.x+previous.width)>Math.max(.35,Math.min(previous.height,item.height)*.12)&&!/\s$/u.test(text)&&!/^\s/u.test(item.text))text+=' ';text+=item.text;previous=item;}return text;}
export function contentOrder(items:PositionedText[]){const rows:PositionedText[][]=[];let row:PositionedText[]=[];for(const item of items){const prev=row.at(-1);if(prev&&(prev.hasEOL||Math.abs(item.y-prev.y)>2||item.x+1<prev.x)){rows.push(row);row=[];}row.push(item);}if(row.length)rows.push(row);return rows.map(joinRow).join('\n');}
export function geometricOrder(items:PositionedText[]){const rows:{y:number;parts:PositionedText[]}[]=[];for(const item of [...items].sort((a,b)=>a.y-b.y||a.x-b.x)){if(!item.text.trim())continue;const row=rows.at(-1);if(row&&Math.abs(row.y-item.y)<=2)row.parts.push(item);else rows.push({y:item.y,parts:[item]});}return rows.map(r=>joinRow(r.parts.sort((a,b)=>a.x-b.x))).join('\n');}
export function columnOrder(items:PositionedText[],columns:{split:number;headerBottom:number;bottom:number}){
 const header:PositionedText[]=[],left:PositionedText[]=[],right:PositionedText[]=[],footer:PositionedText[]=[];
 for(const item of items){
  if(item.x<columns.split)left.push(item);
  else if(item.y<=columns.headerBottom)header.push(item);
  else if(item.y>columns.bottom)footer.push(item);
  else right.push(item);
 }
 return [header,left,right,footer].map(geometricOrder).filter(Boolean).join('\n');
}
export const strictText=(text:string)=>text.normalize('NFC').replace(/\s+/gu,' ').trim();
