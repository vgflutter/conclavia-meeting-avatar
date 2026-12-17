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
     const words=text.split(/\s+/u);
     const wrap=limit=>{
      const lines=[words[0]];
      for(const word of words.slice(1)){const last=lines.at(-1);if(c.measureText(last+' '+word).width<=limit)lines[lines.length-1]+=' '+word;else lines.push(word);}
      return lines;
     };
     let lines=wrap(width);
     const lineHeight=Math.round(size*1.05);
     if(lines.length*lineHeight<=height&&lines.every(line=>c.measureText(line).width<=width)){
      // Balance a short last line without shrinking or shortening the copy.
      if(input.briefLayout&&lines.length>1){
       let low=0,high=width;
       while(high-low>1){
        const mid=(low+high)/2,balanced=wrap(mid);
        if(balanced.length<=lines.length){lines=balanced;high=mid;}else low=mid;
       }
      }
      lines.forEach((line,i)=>write(line,x,y+i*lineHeight,size,color,'Display'));
      return {lines,size,bottom:y+lines.length*lineHeight};
     }
    }
    throw Error('Titolo verificato più lungo del riquadro');
   };
   if(input.briefLayout){
    const edition=input.briefLayout==='edition';
    const ink='#09232d',paper='#fff7e7',gold='#ffcf86',teal='#73e2d9';
    const label=edition?'EDIZIONE COMPLETA':'LA NOTIZIA';
    const right=(text,x,y,size,color)=>{
     c.save();c.textAlign='right';write(text,x,y,size,color);c.restore();
    };
    // The same studio arcs carry through the margins of a full-height
    // thumbnail. The entire headline stays within the square grid preview.
    const globe=(x,y,r,color)=>{
     c.save();c.translate(x,y);c.rotate(-.26);
     const halo=c.createRadialGradient(0,0,r*.28,0,0,r*1.4);
     halo.addColorStop(0,color+'00');halo.addColorStop(.62,color+'21');halo.addColorStop(1,color+'00');
     c.fillStyle=halo;c.fillRect(-r*1.4,-r*1.4,r*2.8,r*2.8);
     c.lineWidth=2;c.strokeStyle=color+'34';c.beginPath();
     for(let i=1;i<=8;i++){
      const lon=Math.sin(i*Math.PI/16);
      c.moveTo(r*lon,0);c.ellipse(0,0,r*lon,r,0,0,Math.PI*2);
     }
     c.moveTo(0,-r);c.lineTo(0,r);
     for(let i=-7;i<=7;i++){
      const lat=i*Math.PI/16,h=r*Math.sin(lat),span=r*Math.cos(lat);
      c.moveTo(-span,h);c.lineTo(span,h);
     }
     c.stroke();c.restore();
    };
    if(kind==='youtubeDaily'){
     c.drawImage(still,0,0,1280,720);
     const fade=c.createLinearGradient(410,0,1280,0);
     fade.addColorStop(0,'#09232d00');fade.addColorStop(.22,ink);fade.addColorStop(1,'#071923');
     c.fillStyle=fade;c.fillRect(410,0,870,720);
     globe(1140,-270,358,gold);
     c.fillStyle=gold;c.fillRect(565,141,46,5);
     write(label,624,127,24,gold);right(input.date,1218,124,28,paper);
     title(input.title,565,208,655,405,104,paper);
    }else{
     // The edition uses the wide opening, the Short uses its selected
     // service. Match the presenter size without stretching either frame.
     const scale=edition&&!input.widePortrait?1.12:1;
     const offset=input.widePortrait?(edition?-377:-237):(edition?-427:-46);
     c.drawImage(still,540*(1-scale),offset,1080*scale,1920*scale);
     const top=c.createLinearGradient(0,0,0,input.widePortrait?465:564);
     top.addColorStop(0,'#061721');top.addColorStop(.78,ink);top.addColorStop(1,'#09232d00');
     c.fillStyle=top;c.fillRect(0,0,1080,564);
     globe(816,-257,570,edition?gold:teal);
     // Logo and date sit to either side of the head. All rules and
     // programme labels belong to the caption panel below the face.
     c.drawImage(brand,66,446,222,222*brand.naturalHeight/brand.naturalWidth);
     right(input.date,1014,455,29,paper);
     const bg=edition?paper:ink,fg=edition?ink:paper;
     c.fillStyle=bg;c.fillRect(0,1080,1080,840);
     c.fillStyle=edition?gold:teal;c.fillRect(0,1080,1080,10);
     write(label,66,1120,32,edition?'#795325':teal);
     title(input.title,66,1180,948,290,edition?124:90,fg);
     const footer=edition?'#845a28':teal;
     c.fillStyle=footer+'55';c.fillRect(66,1575,948,2);
     write('daily.conclavia.me',66,1610,36,fg);
    }
   }else if(kind==='youtubeDaily'){
    c.drawImage(still,0,0,1280,720);
    const fade=c.createLinearGradient(440,0,620,0);fade.addColorStop(0,'transparent');fade.addColorStop(1,navy);
    c.fillStyle=fade;c.fillRect(440,0,840,720);
    c.fillStyle=blue;c.fillRect(596,182,58,5);
    if(input.label)write(input.label,596,111,24,white);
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
    write(input.label||(light?'EDIZIONE DEL GIORNO':'LA NOTIZIA'),699,453,25,white);
    c.fillStyle=light?white:navy;c.fillRect(0,1110,1080,386);
    c.fillStyle=blue;c.fillRect(70,1110,82,8);
    write(input.date,70,1142,60,light?navy:white,'Display');
    title(input.title,70,1245,940,224,80,light?navy:white);
    const bottom=c.createLinearGradient(0,1496,0,1790);bottom.addColorStop(0,'transparent');bottom.addColorStop(1,navy);
    c.fillStyle=bottom;c.fillRect(0,1496,1080,424);
   }
   return canvas.toDataURL('image/jpeg',.94).split(',')[1];
};
