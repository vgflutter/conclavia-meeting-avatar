/* Canvas layout loaded directly into the local, offline cover renderer. */
globalThis.drawDailyCover = async ({kind,format,input,frame,logo,display,sans}) => {
   const load=async(src)=>{const image=new Image();image.src=src;await image.decode();return image;};
   const font=async(name,data)=>{const value=await new FontFace(name,'url(data:font/woff2;base64,'+data+')',{weight:'700'}).load();document.fonts.add(value);};
   const [still,brand]=await Promise.all([load('data:image/png;base64,'+frame),load('data:image/svg+xml;base64,'+logo),font('Display',display),font('Sans',sans)]);
   const canvas=document.createElement('canvas');canvas.width=format.width;canvas.height=format.height;
   const c=canvas.getContext('2d');
   const navy='#091927',blue='#1264ed',white='#fffdf6';
   c.fillStyle=navy;c.fillRect(0,0,canvas.width,canvas.height);
   const write=(text,x,y,size,color,family='Sans')=>{c.font='700 '+size+'px '+family;c.fillStyle=color;c.textBaseline='top';c.fillText(text,x,y);};
   const title=(text,x,y,width,height,max,color)=>{
    for(let size=max;size>=36;size-=2){
     c.font='700 '+size+'px Display';
     const words=text.split(/\s+/u),lines=[words[0]];
     for(const word of words.slice(1)){const last=lines.at(-1);if(c.measureText(last+' '+word).width<=width)lines[lines.length-1]+=' '+word;else lines.push(word);}
     const lineHeight=Math.round(size*1.05);
     if(lines.length*lineHeight<=height&&lines.every(line=>c.measureText(line).width<=width)){
      lines.forEach((line,i)=>write(line,x,y+i*lineHeight,size,color,'Display'));
      return {lines,size,bottom:y+lines.length*lineHeight};
     }
    }
    throw Error('Titolo verificato più lungo del riquadro');
   };
   if(kind==='youtubeDaily'){
    c.drawImage(still,0,0,1280,720);
    const fade=c.createLinearGradient(440,0,620,0);fade.addColorStop(0,'transparent');fade.addColorStop(1,navy);
    c.fillStyle=fade;c.fillRect(440,0,840,720);
    c.fillStyle=blue;c.fillRect(596,182,58,5);
    write(input.date,672,165,28,white);
    title(input.title,596,243,615,305,76,white);
   }else{
    const light=kind==='instagramDaily';
    c.drawImage(still,0,-200,1080,1920);
    c.save();
    c.beginPath();c.rect(0,0,1080,426);c.clip();
    c.filter='blur(50px)';
    c.drawImage(still,-50,-290,1180,1920);
    c.restore();
    const top=c.createLinearGradient(0,0,0,578);top.addColorStop(0,'rgba(9,25,39,.8)');top.addColorStop(.65,'rgba(9,25,39,.98)');top.addColorStop(1,'transparent');
    c.fillStyle=top;c.fillRect(0,0,1080,578);
    // All metadata fits in the central square [420,1500]. The upper band
    // masks the video's temporary cartello and keeps Alex's face unobstructed.
    c.drawImage(brand,70,450,205,205*brand.naturalHeight/brand.naturalWidth);
    c.fillStyle=blue;c.fillRect(639,471,40,5);
    write(light?'EDIZIONE DEL GIORNO':'LA NOTIZIA',699,453,25,white);
    c.fillStyle=light?white:navy;c.fillRect(0,1110,1080,386);
    c.fillStyle=blue;c.fillRect(70,1110,82,8);
    write(input.date,70,1142,60,light?navy:white,'Display');
    title(input.title,70,1245,940,224,80,light?navy:white);
    const bottom=c.createLinearGradient(0,1496,0,1790);bottom.addColorStop(0,'transparent');bottom.addColorStop(1,navy);
    c.fillStyle=bottom;c.fillRect(0,1496,1080,424);
   }
   return canvas.toDataURL('image/jpeg',.94).split(',')[1];
};
