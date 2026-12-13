import {parseRegions} from '../datOcr.js';
// Coordinates relative to the supplied 1280x720 sample; approximate only.
// No crop includes the displayed teacher name or portrait.
const regions={student:[180,395,280,40],studentName:[182,435,278,36],plate:[220,580,185,48],clock:[950,28,86,41],sessionTime:[670,252,145,31],sessionKm:[670,280,155,29],totalKm:[575,449,164,39],totalTime:[580,491,155,39],remainingKm:[750,448,148,40],remainingTime:[750,490,148,40],studentLogin:[905,464,174,28],teacherLogin:[903,512,184,30]};
export async function readDAT(file,onProgress=()=>{}){
 const {createWorker,PSM}=await import('tesseract.js');
 const bitmap=await createImageBitmap(file);let worker;
 try{
  worker=await createWorker('vie+eng',1);await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE});
  const out={};const entries=Object.entries(regions);
  for(let i=0;i<entries.length;i++){
   const [key,[x,y,w,h]]=entries[i];onProgress(`Đang đọc ảnh (${i+1}/${entries.length})`);
   const c=document.createElement('canvas');c.width=w*3;c.height=h*3;
   const ctx=c.getContext('2d');ctx.filter='grayscale(1) contrast(1.6)';ctx.drawImage(bitmap,x*bitmap.width/1280,y*bitmap.height/720,w*bitmap.width/1280,h*bitmap.height/720,0,0,c.width,c.height);
   const {data}=await worker.recognize(c);out[key]=data.confidence>=55?data.text:'';
  }
  return parseRegions(out);
 }finally{bitmap.close();if(worker)await worker.terminate();}
}
